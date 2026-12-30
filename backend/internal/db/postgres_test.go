package db

import (
	"context"
	"crypto/rand"
	"database/sql"
	"errors"
	"net/url"
	"os"
	"strings"
	"sync"
	"testing"
)

// scratchDB creates an empty database on TEST_DATABASE_URL's server and drops it after the test.
// It skips when Postgres is unreachable, unless CI is set.
func scratchDB(t *testing.T) (*sql.DB, string) {
	t.Helper()
	admin := os.Getenv("TEST_DATABASE_URL")
	if admin == "" {
		admin = "postgres://localhost:5432/postgres?sslmode=disable"
	}
	ctx := context.Background()
	_, adminDB, err := Open(ctx, admin)
	if err != nil {
		if os.Getenv("CI") != "" {
			t.Fatalf("Postgres unreachable at %s: %v", Redact(admin), err)
		}
		t.Skipf("Postgres unreachable at %s (set TEST_DATABASE_URL; CI fails instead): %v", Redact(admin), err)
	}
	t.Cleanup(func() { adminDB.Close() })
	name := "deb_test_db_" + strings.ToLower(rand.Text()[:10])
	if _, err := adminDB.Exec(`CREATE DATABASE "` + name + `"`); err != nil {
		t.Fatal(err)
	}
	u, _ := url.Parse(admin)
	u.Path = "/" + name
	_, conn, err := Open(ctx, u.String())
	if err != nil {
		t.Fatal(err)
	}
	t.Cleanup(func() {
		conn.Close()
		if _, err := adminDB.Exec(`DROP DATABASE IF EXISTS "` + name + `" WITH (FORCE)`); err != nil {
			t.Errorf("drop %s: %v", name, err)
		}
	})
	return conn, u.String()
}

func TestMigrateAppliesOnceAndReportsPending(t *testing.T) {
	conn, _ := scratchDB(t)
	ctx := context.Background()
	all, err := files()
	if err != nil {
		t.Fatal(err)
	}
	if len(all) == 0 {
		t.Fatal("no embedded migrations")
	}
	p, err := Pending(ctx, conn)
	if err != nil || len(p) != len(all) {
		t.Fatalf("pending on an empty database = %v, %v; want all %d", p, err, len(all))
	}
	if err := CheckUpToDate(ctx, conn); !errors.Is(err, ErrPending) || !strings.Contains(err.Error(), "go run . migrate") {
		t.Fatalf("CheckUpToDate on an empty database = %v", err)
	}
	ran, err := Migrate(ctx, conn)
	if err != nil || len(ran) != len(all) {
		t.Fatalf("first migrate ran %v, %v", ran, err)
	}
	if ran, err := Migrate(ctx, conn); err != nil || len(ran) != 0 {
		t.Fatalf("second migrate ran %v, %v; want nothing", ran, err)
	}
	if err := CheckUpToDate(ctx, conn); err != nil {
		t.Fatal(err)
	}
	var tables string
	const want = "audit_log cbt_explored cbt_rounds content email_sends entitlements invites member pass_plans progress quiz_attempts quiz_questions theory_attempts theory_questions theory_quizzes webhook_event"
	if err := conn.QueryRow(`SELECT string_agg(table_name, ' ' ORDER BY table_name) FROM information_schema.tables
		WHERE table_schema = 'public' AND table_name <> 'schema_migrations'`).Scan(&tables); err != nil || tables != want {
		t.Fatalf("tables %q, %v; want %q", tables, err, want)
	}
}

func TestConcurrentMigrateAppliesOnce(t *testing.T) {
	_, dsn := scratchDB(t)
	ctx := context.Background()
	const n = 6
	var wg sync.WaitGroup
	total := make(chan int, n)
	start := make(chan struct{})
	for i := 0; i < n; i++ {
		wg.Add(1)
		go func() {
			defer wg.Done()
			client, conn, err := Open(ctx, dsn)
			if err != nil {
				t.Error(err)
				return
			}
			defer client.Close()
			<-start
			ran, err := Migrate(ctx, conn)
			if err != nil {
				t.Error(err)
			}
			total <- len(ran)
		}()
	}
	close(start)
	wg.Wait()
	close(total)
	sum := 0
	for v := range total {
		sum += v
	}
	all, _ := files()
	if sum != len(all) {
		t.Fatalf("%d concurrent runs applied %d migrations in total, want %d", n, sum, len(all))
	}
}

func TestRedact(t *testing.T) {
	if got := Redact("postgres://user:secret@db.example.com:5432/deb?sslmode=require"); strings.Contains(got, "secret") || got != "db.example.com:5432/deb" {
		t.Fatalf("Redact = %q", got)
	}
}
