package main

import (
	"context"
	"fmt"
	"log"
	"os"
	"time"

	"github.com/DriveEqualsBalance/drive-equals-balance/backend/internal/config"
	"github.com/DriveEqualsBalance/drive-equals-balance/backend/internal/db"
	"github.com/DriveEqualsBalance/drive-equals-balance/backend/internal/mail"
	"github.com/DriveEqualsBalance/drive-equals-balance/backend/internal/server"
)

// runReal opens and migrates the database, then runs a subcommand (seed, invite) or the server.
func runReal(cfg config.Config, args []string) error {
	if len(args) > 0 && args[0] == "migrate" {
		if len(args) != 1 {
			return fmt.Errorf("usage: go run . migrate")
		}
		return runMigrate(cfg)
	}
	conn, err := db.OpenSQLite(cfg.DBPath)
	if err != nil {
		return fmt.Errorf("open database %s: %w", cfg.DBPath, err)
	}
	defer conn.Close()
	ctx := context.Background()
	if err := db.MigrateSQLite(ctx, conn); err != nil {
		return fmt.Errorf("migrate: %w", err)
	}
	srv := server.New(server.Options{Config: cfg, DB: conn, Mailer: &mail.Console{W: os.Stdout}})

	if len(args) > 0 {
		switch args[0] {
		case "seed":
			if err := srv.Seed(ctx); err != nil {
				return err
			}
			log.Printf("seeded the content catalogue into %s", cfg.DBPath)
			return nil
		case "invite":
			if len(args) != 2 {
				return fmt.Errorf("usage: go run . invite <email>")
			}
			if err := srv.Invite(ctx, args[1]); err != nil {
				return err
			}
			log.Printf("invited %s", args[1])
			return nil
		default:
			return fmt.Errorf("unknown command %q (want migrate, seed or invite)", args[0])
		}
	}

	if cfg.Dev() {
		if err := srv.SeedIfEmpty(ctx); err != nil {
			return err
		}
	}
	log.Printf("env=%s origin=%s db=%s cookie=%s signup=%s mail=%s", cfg.Env, cfg.PublicOrigin, cfg.DBPath, cfg.SessionCookie, cfg.SignupMode, cfg.MailMode)
	return serve(cfg.Port, srv.Handler(), func(ctx context.Context) { srv.RunCleanup(ctx, time.Hour) })
}

// runMigrate applies the pending Postgres migrations (migrations/) to DATABASE_URL and exits.
func runMigrate(cfg config.Config) error {
	ctx := context.Background()
	client, conn, err := db.Open(ctx, cfg.DatabaseURL)
	if err != nil {
		return fmt.Errorf("open database %s: %w", db.Redact(cfg.DatabaseURL), err)
	}
	defer client.Close()
	ran, err := db.Migrate(ctx, conn)
	for _, name := range ran {
		log.Printf("applied %s", name)
	}
	if err != nil {
		return fmt.Errorf("migrate: %w", err)
	}
	if len(ran) == 0 {
		log.Printf("%s is up to date", db.Redact(cfg.DatabaseURL))
	}
	return nil
}
