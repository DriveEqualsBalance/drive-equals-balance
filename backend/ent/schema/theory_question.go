package schema

import (
	"entgo.io/ent"
	"entgo.io/ent/dialect"
	"entgo.io/ent/dialect/entsql"
	"entgo.io/ent/schema"
	"entgo.io/ent/schema/field"
)

// TheoryQuestion is one question of the practice theory test bank (internal/theory/bank), upserted
// by `go run . seed-theory`. Options[0] is the right answer; a test shows them shuffled and
// never sends which is right until the test is finished.
type TheoryQuestion struct{ ent.Schema }

func (TheoryQuestion) Annotations() []schema.Annotation {
	return []schema.Annotation{entsql.Annotation{Table: "theory_questions"}}
}

func (TheoryQuestion) Fields() []ent.Field {
	return []ent.Field{
		field.Text("id").Immutable().NotEmpty(),
		// One of the 14 topic ids (internal/theory/topics.go).
		field.Text("topic"),
		field.Text("prompt"),
		field.JSON("options", []string{}).SchemaType(map[string]string{dialect.Postgres: "jsonb"}),
		field.Text("explain"),
		field.Text("source"),
		// A file in public/theory/signs/, or "" for none; alt describes how it looks.
		field.Text("sign").Default(""),
		field.Text("alt").Default(""),
		field.Time("updated_at"),
	}
}
