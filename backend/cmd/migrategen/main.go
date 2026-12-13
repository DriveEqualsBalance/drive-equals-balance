// Command migrategen writes the next versioned SQL migration into migrations/ by diffing the ent
// schema (ent/schema) against the existing migration files.
//
//	cd backend
//	go generate ./ent                 # after editing ent/schema
//	go run ./cmd/migrategen add_foo   # writes migrations/<timestamp>_add_foo.sql and updates atlas.sum
//
// It needs a Postgres server to replay the existing migrations on: it creates a scratch database
// (deb_migrategen_<random>) on MIGRATE_DEV_URL (default postgres://localhost:5432/postgres?sslmode=disable),
// and drops it again when done. Nothing is written when the schema has not changed.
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
	"strings"

	"ariga.io/atlas/sql/migrate"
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
	scratch := "deb_migrategen_" + strings.ToLower(rand.Text()[:12])
	if _, err := adminDB.ExecContext(ctx, `CREATE DATABASE "`+scratch+`"`); err != nil {
		return fmt.Errorf("create scratch database: %w", err)
	}
	defer func() {
		if _, derr := adminDB.ExecContext(context.Background(), `DROP DATABASE IF EXISTS "`+scratch+`" WITH (FORCE)`); derr != nil {
			err = errors.Join(err, fmt.Errorf("drop scratch database %s: %w", scratch, derr))
		}
	}()

	u, err := url.Parse(admin)
	if err != nil {
		return err
	}
	u.Path = "/" + scratch
	devDB, err := sql.Open("pgx", u.String())
	if err != nil {
		return err
	}
	defer devDB.Close()

	dir, err := migrate.NewLocalDir("migrations")
	if err != nil {
		return fmt.Errorf("open migrations/ (run from backend/): %w", err)
	}
	m, err := schema.NewMigrate(entsql.OpenDB(dialect.Postgres, devDB),
		schema.WithDir(dir),
		schema.WithMigrationMode(schema.ModeReplay),
		schema.WithDialect(dialect.Postgres),
		schema.WithFormatter(migrate.DefaultFormatter),
		schema.WithErrNoPlan(true),
	)
	if err != nil {
		return err
	}
	switch err := m.NamedDiff(ctx, name, entmigrate.Tables...); {
	case errors.Is(err, migrate.ErrNoPlan):
		log.Print("schema unchanged: no migration written")
		return nil
	case err != nil:
		return fmt.Errorf("diff: %w", err)
	}
	log.Printf("wrote a migration named %q into migrations/; review it and commit it with the schema", name)
	return nil
}
