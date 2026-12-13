// Package ent holds the generated ent client for the members database. The schema is in
// ent/schema; everything else in this directory is generated (and committed).
//
// After editing ent/schema:
//
//	go generate ./ent                     # regenerate the ent code
//	go run ./cmd/migrategen <name>        # write the next SQL migration into migrations/
//
// then commit the schema, the generated code and the new migration together.
package ent

//go:generate go tool ent generate --feature sql/upsert,sql/lock,sql/execquery,sql/versioned-migration ./schema
