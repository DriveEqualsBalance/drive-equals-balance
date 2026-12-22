// Command server is the Drive Equals Balance members API (docs/specs/members-api.md).
//
//	go run .                 the real server on :8080 (Postgres at DATABASE_URL, mail printed to stdout)
//	go run . -stub           fixtures only, no database, on :8090 (for frontend work)
//	go run . migrate         apply pending Postgres migrations (migrations/) to DATABASE_URL
//	go run . seed            upsert the content catalogue
//	go run . seed-quiz       upsert the Pass Plan quiz bank
//	go run . seed-theory     upsert the theory test bank
//	go run . invite <email>  add an address to the invite list (SIGNUP_MODE=invite)
//	go run . preview-mail [dir]  render every email to HTML and text files (no database, no sending)
//
// Configuration is read from the environment; see README.md.
package main

import (
	"context"
	"errors"
	"flag"
	"fmt"
	"log"
	"net/http"
	"os"
	"os/signal"
	"path/filepath"
	"strings"
	"syscall"
	"time"

	"github.com/DriveEqualsBalance/drive-equals-balance/backend/internal/config"
	"github.com/DriveEqualsBalance/drive-equals-balance/backend/internal/mail"
	"github.com/DriveEqualsBalance/drive-equals-balance/backend/internal/stub"
)

func main() {
	// Local settings (git-ignored). Real environment variables win over the file.
	if n, err := config.LoadEnvFile(config.EnvFile, os.LookupEnv, os.Setenv); err != nil {
		log.Fatalf("%s: %v", config.EnvFile, err)
	} else if n > 0 {
		log.Printf("loaded %d setting(s) from %s", n, config.EnvFile)
	}
	stubMode := flag.Bool("stub", false, "serve fixtures only (no database), default port 8090")
	port := flag.String("port", "", "port to listen on (overrides PORT)")
	flag.Parse()

	if err := run(*stubMode, *port, flag.Args()); err != nil {
		log.Fatal(err)
	}
}

func run(stubMode bool, port string, args []string) error {
	if stubMode {
		if err := stub.Guard(os.Getenv); err != nil {
			return err
		}
		if port == "" {
			port = os.Getenv("STUB_PORT")
		}
		if port == "" {
			port = "8090"
		}
		origin := os.Getenv("PUBLIC_ORIGIN")
		if origin == "" {
			origin = "http://localhost:3000"
		}
		log.Printf("STUB mode: fixtures only, no database. Origin %s. Send Authorization: Bearer %s to sign in as the demo member; header %s picks errors.",
			origin, stub.DemoToken, stub.ScenarioHeader)
		return serve(port, stub.New().Handler(origin), nil)
	}

	if len(args) > 0 && args[0] == "preview-mail" {
		dir := filepath.Join(os.TempDir(), "deb-mail-preview")
		if len(args) > 1 {
			dir = args[1]
		}
		origin := strings.TrimRight(os.Getenv("PUBLIC_ORIGIN"), "/")
		if origin == "" {
			origin = "http://localhost:3000"
		}
		if err := mail.WritePreviews(dir, origin); err != nil {
			return err
		}
		log.Printf("wrote email previews to %s (open index.html; the logo loads from %s)", dir, origin)
		return nil
	}

	cfg, err := config.Load(os.Getenv)
	if err != nil {
		return fmt.Errorf("config: %w", err)
	}
	if port != "" {
		cfg.Port = port
	}
	return runReal(cfg, args)
}

// serve runs the HTTP server until SIGINT/SIGTERM, then shuts down gracefully.
// background, if non-nil, runs alongside with a context that is cancelled on shutdown.
func serve(port string, h http.Handler, background func(context.Context)) error {
	srv := &http.Server{
		Addr:              ":" + port,
		Handler:           logRequests(h),
		ReadHeaderTimeout: 5 * time.Second,
		ReadTimeout:       15 * time.Second,
		WriteTimeout:      30 * time.Second,
		IdleTimeout:       60 * time.Second,
		MaxHeaderBytes:    16 << 10,
	}
	ctx, cancel := context.WithCancel(context.Background())
	defer cancel()
	if background != nil {
		go background(ctx)
	}

	errc := make(chan error, 1)
	go func() {
		log.Printf("api listening on http://localhost:%s", port)
		if err := srv.ListenAndServe(); err != nil && !errors.Is(err, http.ErrServerClosed) {
			errc <- err
		}
		close(errc)
	}()

	stop := make(chan os.Signal, 1)
	signal.Notify(stop, os.Interrupt, syscall.SIGTERM)
	select {
	case err := <-errc:
		return err
	case <-stop:
	}
	cancel()
	sctx, scancel := context.WithTimeout(context.Background(), 5*time.Second)
	defer scancel()
	return srv.Shutdown(sctx)
}

// statusRecorder captures the status code for the request log.
type statusRecorder struct {
	http.ResponseWriter
	status int
}

func (s *statusRecorder) WriteHeader(code int) {
	s.status = code
	s.ResponseWriter.WriteHeader(code)
}

// logRequests logs method, path (never the query) and status.
func logRequests(next http.Handler) http.Handler {
	return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		start := time.Now()
		rec := &statusRecorder{ResponseWriter: w, status: http.StatusOK}
		next.ServeHTTP(rec, r)
		log.Printf("%s %s %d %s", r.Method, r.URL.EscapedPath(), rec.status, time.Since(start).Round(time.Microsecond))
	})
}
