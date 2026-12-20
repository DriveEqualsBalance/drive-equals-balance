package schema

import (
	"entgo.io/ent"
	"entgo.io/ent/dialect"
	"entgo.io/ent/dialect/entsql"
	"entgo.io/ent/schema"
	"entgo.io/ent/schema/field"
)

// QuizQuestion is one question of the Pass Plan quiz bank (internal/quiz/bank), upserted by
// `go run . seed-quiz`. Options[0] is the correct answer; the API shows them shuffled per attempt
// and never sends which is right until the rider answers.
type QuizQuestion struct{ ent.Schema }

func (QuizQuestion) Annotations() []schema.Annotation {
	return []schema.Annotation{entsql.Annotation{Table: "quiz_questions"}}
}

func (QuizQuestion) Fields() []ent.Field {
	return []ent.Field{
		field.Text("id").Immutable().NotEmpty(),
		// The Pass Plan areas (report item ids) the question belongs to.
		field.JSON("areas", []string{}).SchemaType(map[string]string{dialect.Postgres: "jsonb"}),
		field.Text("prompt"),
		field.JSON("options", []string{}).SchemaType(map[string]string{dialect.Postgres: "jsonb"}),
		field.Text("explain"),
		field.Text("source"),
		field.Time("updated_at"),
	}
}
