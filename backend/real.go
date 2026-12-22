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

// runReal opens Postgres (DATABASE_URL), then runs a subcommand (migrate, seed, seed-quiz, seed-theory, invite) or the
// server. Only migrate changes the schema: everything else refuses to run while a migration is
// pending.
func runReal(cfg config.Config, args []string) error {
	ctx := context.Background()
	client, conn, err := db.Open(ctx, cfg.DatabaseURL)
	if err != nil {
		return fmt.Errorf("open database %s: %w", db.Redact(cfg.DatabaseURL), err)
	}
	defer client.Close()

	if len(args) > 0 && args[0] == "migrate" {
		if len(args) != 1 {
			return fmt.Errorf("usage: go run . migrate")
		}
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

	if err := db.CheckUpToDate(ctx, conn); err != nil {
		return fmt.Errorf("%s: %w", db.Redact(cfg.DatabaseURL), err)
	}
	var mailer mail.Mailer = &mail.Console{W: os.Stdout}
	if cfg.MailMode == "resend" {
		mailer = &mail.Resend{APIKey: cfg.ResendAPIKey, From: cfg.MailFrom, Origin: cfg.PublicOrigin, AssetOrigin: cfg.MailAssetOrigin}
	}
	srv := server.New(server.Options{Config: cfg, Client: client, Mailer: mailer})

	if len(args) > 0 {
		switch args[0] {
		case "seed":
			if err := srv.Seed(ctx); err != nil {
				return err
			}
			log.Printf("seeded the content catalogue into %s", db.Redact(cfg.DatabaseURL))
			return nil
		case "seed-quiz":
			n, err := srv.SeedQuiz(ctx)
			if err != nil {
				return err
			}
			log.Printf("seeded %d quiz questions into %s", n, db.Redact(cfg.DatabaseURL))
			return nil
		case "seed-theory":
			n, err := srv.SeedTheory(ctx)
			if err != nil {
				return err
			}
			log.Printf("seeded %d theory test questions into %s", n, db.Redact(cfg.DatabaseURL))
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
			return fmt.Errorf("unknown command %q (want migrate, seed, seed-quiz, seed-theory or invite)", args[0])
		}
	}

	if cfg.Dev() {
		if err := srv.SeedIfEmpty(ctx); err != nil {
			return err
		}
		if _, err := srv.SeedQuiz(ctx); err != nil {
			return err
		}
	}
	if err := cfg.ValidateServe(); err != nil {
		return fmt.Errorf("config: %w", err)
	}
	log.Printf("env=%s origin=%s db=%s signup=%s mail=%s", cfg.Env, cfg.PublicOrigin, db.Redact(cfg.DatabaseURL), cfg.SignupMode, cfg.MailMode)
	if !srv.AccountDeletionEnabled() {
		log.Printf("account deletion is disabled: set NEON_API_KEY and NEON_PROJECT_ID (DELETE /api/account/data answers 503)")
	}
	return serve(cfg.Port, srv.Handler(), func(ctx context.Context) { srv.RunCleanup(ctx, time.Hour) })
}
