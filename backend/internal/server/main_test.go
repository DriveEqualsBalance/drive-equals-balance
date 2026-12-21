package server

import (
	"context"
	"crypto/rand"
	"database/sql"
	"fmt"
	"net/url"
	"os"
	"strings"
	"testing"

	"github.com/DriveEqualsBalance/drive-equals-balance/backend/internal/db"
)

// The tests run against the Postgres at TEST_DATABASE_URL (default: the local server as the
// current OS user). TestMain migrates a template database once with the real migrator; every
// harness gets its own copy (CREATE DATABASE … TEMPLATE …), dropped when its test ends.
var (
	testAdminURL   string // a database on the test server to run CREATE/DROP DATABASE from
	testTemplateDB string // the migrated template
	testSkip       string // why database tests are skipped (Postgres unreachable outside CI)
)

func TestMain(m *testing.M) { os.Exit(runTests(m)) }

func runTests(m *testing.M) int {
	testAdminURL = os.Getenv("TEST_DATABASE_URL")
	if testAdminURL == "" {
		testAdminURL = "postgres://localhost:5432/postgres?sslmode=disable"
	}
	ctx := context.Background()
	client, admin, err := db.Open(ctx, testAdminURL)
	if err != nil {
		msg := fmt.Sprintf("Postgres is unreachable at %s (%v). Start it or set TEST_DATABASE_URL.", db.Redact(testAdminURL), err)
		if os.Getenv("CI") != "" {
			fmt.Fprintln(os.Stderr, "FAIL: "+msg+" CI is set, so this is a failure, not a skip.")
			return 1
		}
		testSkip = msg + " Database tests are skipped (with CI set they fail)."
		fmt.Fprintln(os.Stderr, "SKIP: "+testSkip)
		return m.Run()
	}
	defer client.Close()

	testTemplateDB = "deb_test_tpl_" + strings.ToLower(rand.Text()[:12])
	if _, err := admin.ExecContext(ctx, `CREATE DATABASE "`+testTemplateDB+`"`); err != nil {
		fmt.Fprintln(os.Stderr, "create template database:", err)
		return 1
	}
	defer func() {
		if _, err := admin.ExecContext(ctx, `DROP DATABASE IF EXISTS "`+testTemplateDB+`" WITH (FORCE)`); err != nil {
			fmt.Fprintln(os.Stderr, "drop template database:", err)
		}
	}()
	if err := migrateTemplate(ctx); err != nil {
		fmt.Fprintln(os.Stderr, "migrate template database:", err)
		return 1
	}
	return m.Run()
}

func migrateTemplate(ctx context.Context) error {
	client, conn, err := db.Open(ctx, dbURL(testTemplateDB))
	if err != nil {
		return err
	}
	defer client.Close() // no connection may stay open: CREATE DATABASE … TEMPLATE needs it idle
	// The stand-in for Neon Auth's schema, created before our migrations as on a real Neon branch
	// (Neon owns it; our migrations never touch it). Columns as Better Auth names them, and ids are uuid as on real Neon.
	if _, err := conn.ExecContext(ctx, neonAuthStandIn); err != nil {
		return fmt.Errorf("neon_auth stand-in: %w", err)
	}
	_, err = db.Migrate(ctx, conn)
	return err
}

const neonAuthStandIn = `CREATE SCHEMA neon_auth;
CREATE TABLE neon_auth."user" (
	id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
	email text NOT NULL,
	name text,
	"emailVerified" boolean NOT NULL DEFAULT false,
	"createdAt" timestamptz NOT NULL DEFAULT now(),
	role text
);
CREATE TABLE neon_auth.session (
	id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
	"userId" uuid NOT NULL REFERENCES neon_auth."user" (id) ON DELETE CASCADE,
	"createdAt" timestamptz NOT NULL DEFAULT now()
);`

// dbURL is TEST_DATABASE_URL pointed at another database on the same server.
func dbURL(name string) string {
	u, err := url.Parse(testAdminURL)
	if err != nil {
		panic(err)
	}
	u.Path = "/" + name
	return u.String()
}

// newTestDB creates a migrated database for one test from the template and drops it when the test
// ends. It skips the test when Postgres is unreachable (outside CI).
func newTestDB(t *testing.T) (dsn string) {
	t.Helper()
	if testSkip != "" {
		t.Skip(testSkip)
	}
	admin, err := sql.Open("pgx", testAdminURL)
	if err != nil {
		t.Fatal(err)
	}
	name := "deb_test_" + strings.ToLower(rand.Text()[:12])
	if _, err := admin.Exec(`CREATE DATABASE "` + name + `" TEMPLATE "` + testTemplateDB + `"`); err != nil {
		admin.Close()
		t.Fatalf("create test database: %v", err)
	}
	t.Cleanup(func() {
		defer admin.Close()
		if _, err := admin.Exec(`DROP DATABASE IF EXISTS "` + name + `" WITH (FORCE)`); err != nil {
			t.Errorf("drop test database %s: %v", name, err)
		}
	})
	return dbURL(name)
}
