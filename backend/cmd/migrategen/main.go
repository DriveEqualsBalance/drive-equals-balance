// Command migrategen writes the next versioned SQL migration into migrations/ by diffing the ent
// schema (ent/schema) against the existing migration files.
//
//	cd backend
//	go generate ./ent                 # after editing ent/schema
//	go run ./cmd/migrategen add_foo   # writes migrations/<timestamp>_add_foo.sql and updates atlas.sum
//
// It needs a Postgres server to replay the existing migrations on: it creates two scratch databases
// (deb_migrategen_<random>) on MIGRATE_DEV_URL (default postgres://localhost:5432/postgres?sslmode=disable),
// and drops them again when done. Nothing is written when the schema has not changed.
//
// ent's diff only ever creates or alters tables. So that deleting a schema from ent/schema drops
// its table, migrategen also replays the migrations on its own, lists the tables they leave that
// ent/schema no longer has, and adds a DROP TABLE for each to the end of the new migration. Only
// the tables our own migrations made are considered (the replay starts from an empty database),
// so a schema owned by someone else, such as Neon Auth's neon_auth, can never be dropped.
package main

import (
	"context"
	"crypto/rand"
	"database/sql"
	"errors"
	"fmt"
	"log"
	"net/url"
	"os"
	"sort"
	"strings"

	"ariga.io/atlas/sql/migrate"
	"ariga.io/atlas/sql/postgres"
	atlas "ariga.io/atlas/sql/schema"
	"entgo.io/ent/dialect"
	entsql "entgo.io/ent/dialect/sql"
	"entgo.io/ent/dialect/sql/schema"
	_ "github.com/jackc/pgx/v5/stdlib"

	entmigrate "github.com/DriveEqualsBalance/drive-equals-balance/backend/ent/migrate"
)

func main() {
	log.SetFlags(0)
	if len(os.Args) != 2 || strings.TrimSpace(os.Args[1]) == "" {
		log.Fatal("usage: go run ./cmd/migrategen <migration_name>")
	}
	if err := run(context.Background(), os.Args[1]); err != nil {
		log.Fatal(err)
	}
}

func run(ctx context.Context, name string) (err error) {
	admin := os.Getenv("MIGRATE_DEV_URL")
	if admin == "" {
		admin = "postgres://localhost:5432/postgres?sslmode=disable"
	}
	adminDB, err := sql.Open("pgx", admin)
	if err != nil {
		return err
	}
	defer adminDB.Close()
	var cleanups []func() error
	defer func() {
		for _, c := range cleanups {
			err = errors.Join(err, c())
		}
	}()
	// scratch creates an empty database on the server, dropped when run returns.
	scratch := func() (*sql.DB, error) {
		name := "deb_migrategen_" + strings.ToLower(rand.Text()[:12])
		if _, err := adminDB.ExecContext(ctx, `CREATE DATABASE "`+name+`"`); err != nil {
			return nil, fmt.Errorf("create scratch database: %w", err)
		}
		u, err := url.Parse(admin)
		if err != nil {
			return nil, err
		}
		u.Path = "/" + name
		db, err := sql.Open("pgx", u.String())
		if err != nil {
			return nil, err
		}
		cleanups = append(cleanups, func() error {
			db.Close()
			if _, err := adminDB.ExecContext(context.Background(), `DROP DATABASE IF EXISTS "`+name+`" WITH (FORCE)`); err != nil {
				return fmt.Errorf("drop scratch database %s: %w", name, err)
			}
			return nil
		})
		return db, nil
	}

	dir, err := migrate.NewLocalDir("migrations")
	if err != nil {
		return fmt.Errorf("open migrations/ (run from backend/): %w", err)
	}

	replayDB, err := scratch()
	if err != nil {
		return err
	}
	drops, err := dropRemovedTables(ctx, replayDB, dir)
	if err != nil {
		return err
	}

	devDB, err := scratch()
	if err != nil {
		return err
	}
	format := appendFormatter{next: migrate.DefaultFormatter, extra: drops}
	m, err := schema.NewMigrate(entsql.OpenDB(dialect.Postgres, devDB),
		schema.WithDir(dir),
		schema.WithMigrationMode(schema.ModeReplay),
		schema.WithDialect(dialect.Postgres),
		schema.WithFormatter(format),
		schema.WithErrNoPlan(true),
	)
	if err != nil {
		return err
	}
	switch err := m.NamedDiff(ctx, name, entmigrate.Tables...); {
	case errors.Is(err, migrate.ErrNoPlan) && len(drops) > 0:
		// Nothing to add or alter, only tables to drop. (Exercised by hand on 2026-12-14 against a
		// scratch copy of migrations/ with one extra table; the neon_auth migration itself went
		// through the branch above.)
		if err := migrate.NewPlanner(nil, dir, migrate.PlanFormat(format)).WritePlan(&migrate.Plan{Name: name}); err != nil {
			return fmt.Errorf("write plan: %w", err)
		}
	case errors.Is(err, migrate.ErrNoPlan):
		log.Print("schema unchanged: no migration written")
		return nil
	case err != nil:
		return fmt.Errorf("diff: %w", err)
	}
	log.Printf("wrote a migration named %q into migrations/; review it and commit it with the schema", name)
	return nil
}

// dropRemovedTables replays the migration directory on db (an empty scratch database) and plans
// a DROP TABLE for each table it leaves that ent/schema no longer has, dependants first.
func dropRemovedTables(ctx context.Context, db *sql.DB, dir migrate.Dir) ([]*migrate.Change, error) {
	drv, err := postgres.Open(db)
	if err != nil {
		return nil, err
	}
	ex, err := migrate.NewExecutor(drv, dir, &migrate.NopRevisionReadWriter{})
	if err != nil {
		return nil, err
	}
	if err := ex.ExecuteN(ctx, 0); err != nil && !errors.Is(err, migrate.ErrNoPendingFiles) {
		return nil, fmt.Errorf("replay migrations: %w", err)
	}
	current, err := drv.InspectSchema(ctx, "public", nil)
	if err != nil {
		return nil, err
	}
	keep := map[string]bool{}
	for _, t := range entmigrate.Tables {
		keep[t.Name] = true
	}
	removed := map[string]*atlas.Table{}
	for _, t := range current.Tables {
		if !keep[t.Name] {
			removed[t.Name] = t
		}
	}
	if len(removed) == 0 {
		return nil, nil
	}
	// Dependants first: a removed table that references another removed table is dropped before it.
	// (Foreign keys from kept tables to removed ones are dropped by ent's diff earlier in the file.)
	var order []string
	done := map[string]bool{}
	var visit func(n string)
	visit = func(n string) {
		if done[n] {
			return
		}
		done[n] = true
		for _, other := range sortedKeys(removed) {
			for _, fk := range removed[other].ForeignKeys {
				if fk.RefTable != nil && fk.RefTable.Name == n && other != n {
					visit(other)
				}
			}
		}
		order = append(order, n)
	}
	for _, n := range sortedKeys(removed) {
		visit(n)
	}
	log.Printf("!!! WILL DROP %d TABLE(S) that ent/schema no longer has: %s. Their data is lost when this migration runs; review before committing.",
		len(order), strings.Join(order, ", "))
	changes := make([]atlas.Change, 0, len(order))
	for _, n := range order {
		changes = append(changes, &atlas.DropTable{T: removed[n]})
	}
	// No schema qualifier, like ent's statements: the migration applies to the connection's schema.
	plan, err := drv.PlanChanges(ctx, "drop", changes, func(o *migrate.PlanOptions) {
		none := ""
		o.SchemaQualifier = &none
	})
	if err != nil {
		return nil, fmt.Errorf("plan drops: %w", err)
	}
	return plan.Changes, nil
}

func sortedKeys[V any](m map[string]V) []string {
	keys := make([]string, 0, len(m))
	for k := range m {
		keys = append(keys, k)
	}
	sort.Strings(keys)
	return keys
}

// appendFormatter formats a plan with extra changes added at its end.
type appendFormatter struct {
	next  migrate.Formatter
	extra []*migrate.Change
}

func (f appendFormatter) Format(p *migrate.Plan) ([]migrate.File, error) {
	cp := *p
	cp.Changes = append(append([]*migrate.Change{}, p.Changes...), f.extra...)
	return f.next.Format(&cp)
}
