package db

import (
	"context"
	"database/sql"
	"errors"
	"fmt"
	"io/fs"
	neturl "net/url"
	"path"
	"sort"
	"strings"
	"time"

	"ariga.io/atlas/sql/migrate"
	"entgo.io/ent/dialect"
	entsql "entgo.io/ent/dialect/sql"
	_ "github.com/jackc/pgx/v5/stdlib" // registers the "pgx" driver

	"github.com/DriveEqualsBalance/drive-equals-balance/backend/ent"
	pgmigrations "github.com/DriveEqualsBalance/drive-equals-balance/backend/migrations"
)

// Pool limits: modest, because on serverless every instance has its own pool.
const (
	maxOpenConns    = 10
	maxIdleConns    = 4
	connMaxIdleTime = 5 * time.Minute
	connMaxLifetime = 30 * time.Minute
)

// migrateLockID is the pg_advisory_lock key held while migrating ("deb-migr" in ASCII).
const migrateLockID int64 = 0x6465622d6d696772

// Open connects to Postgres at url (pgx) and returns an ent client and the underlying *sql.DB,
// which share one pool. Closing the client closes the pool.
func Open(ctx context.Context, url string) (*ent.Client, *sql.DB, error) {
	conn, err := sql.Open("pgx", url)
	if err != nil {
		return nil, nil, err
	}
	conn.SetMaxOpenConns(maxOpenConns)
	conn.SetMaxIdleConns(maxIdleConns)
	conn.SetConnMaxIdleTime(connMaxIdleTime)
	conn.SetConnMaxLifetime(connMaxLifetime)
	pctx, cancel := context.WithTimeout(ctx, 5*time.Second)
	defer cancel()
	if err := conn.PingContext(pctx); err != nil {
		conn.Close()
		return nil, nil, err
	}
	return ent.NewClient(ent.Driver(entsql.OpenDB(dialect.Postgres, conn))), conn, nil
}

type migration struct {
	version string // the file name's timestamp prefix
	name    string // the file name
}

// files lists the embedded migrations in order, after checking them against atlas.sum (so a
// hand-edited or half-added migration is refused).
func files() ([]migration, error) {
	dir := &migrate.MemDir{}
	entries, err := fs.ReadDir(pgmigrations.FS, ".")
	if err != nil {
		return nil, err
	}
	var out []migration
	for _, e := range entries {
		b, err := fs.ReadFile(pgmigrations.FS, e.Name())
		if err != nil {
			return nil, err
		}
		if err := dir.WriteFile(e.Name(), b); err != nil {
			return nil, err
		}
		if path.Ext(e.Name()) != ".sql" {
			continue
		}
		v, _, ok := strings.Cut(e.Name(), "_")
		if !ok || v == "" {
			return nil, fmt.Errorf("migration %s: name must be <version>_<name>.sql", e.Name())
		}
		out = append(out, migration{version: v, name: e.Name()})
	}
	if err := migrate.Validate(dir); err != nil {
		return nil, fmt.Errorf("migrations do not match atlas.sum (regenerate with go run ./cmd/migrategen): %w", err)
	}
	sort.Slice(out, func(i, j int) bool { return out[i].version < out[j].version })
	return out, nil
}

const createVersions = `CREATE TABLE IF NOT EXISTS schema_migrations (
	version    text PRIMARY KEY,
	name       text NOT NULL,
	applied_at timestamptz NOT NULL DEFAULT now()
)`

type queryer interface {
	QueryContext(ctx context.Context, query string, args ...any) (*sql.Rows, error)
	QueryRowContext(ctx context.Context, query string, args ...any) *sql.Row
}

// applied returns the recorded versions (none if schema_migrations doesn't exist yet).
func applied(ctx context.Context, q queryer) (map[string]bool, error) {
	done := map[string]bool{}
	var exists bool
	if err := q.QueryRowContext(ctx, `SELECT to_regclass('schema_migrations') IS NOT NULL`).Scan(&exists); err != nil {
		return nil, err
	}
	if !exists {
		return done, nil
	}
	rows, err := q.QueryContext(ctx, `SELECT version FROM schema_migrations`)
	if err != nil {
		return nil, err
	}
	defer rows.Close()
	for rows.Next() {
		var v string
		if err := rows.Scan(&v); err != nil {
			return nil, err
		}
		done[v] = true
	}
	return done, rows.Err()
}

// Pending returns the names of the embedded migrations not yet applied to the database.
func Pending(ctx context.Context, conn *sql.DB) ([]string, error) {
	all, err := files()
	if err != nil {
		return nil, err
	}
	done, err := applied(ctx, conn)
	if err != nil {
		return nil, err
	}
	var out []string
	for _, m := range all {
		if !done[m.version] {
			out = append(out, m.name)
		}
	}
	return out, nil
}

// ErrPending is returned by CheckUpToDate when migrations are waiting to be applied.
var ErrPending = errors.New("the database schema is out of date")

// CheckUpToDate returns an error wrapping ErrPending, naming the migrations and the command to
// apply them, if any migration is unapplied.
func CheckUpToDate(ctx context.Context, conn *sql.DB) error {
	p, err := Pending(ctx, conn)
	if err != nil {
		return fmt.Errorf("check migrations: %w", err)
	}
	if len(p) > 0 {
		return fmt.Errorf("%w: %d migration(s) pending (%s); run `go run . migrate` first", ErrPending, len(p), strings.Join(p, ", "))
	}
	return nil
}

// Migrate applies every embedded migration not yet recorded in schema_migrations, in order, each
// in its own transaction together with its record. It holds a session-level advisory lock for the
// whole run, so concurrent runs queue and the later ones find nothing to do. It returns the names
// of the migrations it applied.
func Migrate(ctx context.Context, conn *sql.DB) ([]string, error) {
	all, err := files()
	if err != nil {
		return nil, err
	}
	c, err := conn.Conn(ctx)
	if err != nil {
		return nil, err
	}
	defer c.Close()
	if _, err := c.ExecContext(ctx, `SELECT pg_advisory_lock($1)`, migrateLockID); err != nil {
		return nil, fmt.Errorf("migration lock: %w", err)
	}
	defer c.ExecContext(context.WithoutCancel(ctx), `SELECT pg_advisory_unlock($1)`, migrateLockID)

	if _, err := c.ExecContext(ctx, createVersions); err != nil {
		return nil, err
	}
	done, err := applied(ctx, c)
	if err != nil {
		return nil, err
	}
	var ran []string
	for _, m := range all {
		if done[m.version] {
			continue
		}
		body, err := fs.ReadFile(pgmigrations.FS, m.name)
		if err != nil {
			return ran, err
		}
		tx, err := c.BeginTx(ctx, nil)
		if err != nil {
			return ran, err
		}
		if _, err := tx.ExecContext(ctx, string(body)); err != nil {
			tx.Rollback()
			return ran, fmt.Errorf("migration %s: %w", m.name, err)
		}
		if _, err := tx.ExecContext(ctx, `INSERT INTO schema_migrations (version, name) VALUES ($1, $2)`, m.version, m.name); err != nil {
			tx.Rollback()
			return ran, fmt.Errorf("record migration %s: %w", m.name, err)
		}
		if err := tx.Commit(); err != nil {
			return ran, fmt.Errorf("migration %s: %w", m.name, err)
		}
		ran = append(ran, m.name)
	}
	return ran, nil
}

// Redact returns url for logs: host, port and database only, never the user or password.
func Redact(raw string) string {
	u, err := neturl.Parse(raw)
	if err != nil || u.Host == "" {
		return "(database url)"
	}
	return u.Host + u.Path
}
