// Package migrations embeds the versioned SQL migrations (Atlas directory format: one
// <timestamp>_<name>.sql per change, plus atlas.sum). They are generated from ent/schema by
// `go run ./cmd/migrategen <name>`, reviewed in PRs, and applied by `go run . migrate`
// (internal/db.Migrate). Never edit an applied file: generate a new one.
package migrations

import "embed"

// FS holds the migration files and atlas.sum.
//
//go:embed *.sql atlas.sum
var FS embed.FS
