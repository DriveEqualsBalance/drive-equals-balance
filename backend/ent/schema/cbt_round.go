package schema

import (
	"entgo.io/ent"
	"entgo.io/ent/dialect"
	"entgo.io/ent/dialect/entsql"
	"entgo.io/ent/schema"
	"entgo.io/ent/schema/field"
	"entgo.io/ent/schema/index"

	"github.com/DriveEqualsBalance/drive-equals-balance/backend/internal/cbt"
)

// CbtRound is one member's round of questions in the CBT course's interactive lessons, with each
// answer and when it was given. It's the only record of what they know: progress and revision dates
// are worked out from it (cbt.Progress). Rounds with any answer are kept, finished or not. It holds
// knowledge only, never practical competence, and shares nothing with the Pass Plan's quizzes. No
// foreign key on user_id (Neon owns neon_auth); deleted with the member's data.
type CbtRound struct{ ent.Schema }

func (CbtRound) Annotations() []schema.Annotation {
	return []schema.Annotation{entsql.Annotation{Table: "cbt_rounds"}}
}

func (CbtRound) Fields() []ent.Field {
	jsonb := map[string]string{dialect.Postgres: "jsonb"}
	return []ent.Field{
		field.Text("id").Immutable().NotEmpty(),
		field.Text("user_id").Immutable().NotEmpty(),
		// The curriculum the round belongs to and its version when asked.
		field.Text("framework").Immutable().NotEmpty(),
		field.Text("curriculum_version").Immutable().NotEmpty(),
		field.Text("section").Immutable().NotEmpty(),
		field.Text("kind").Immutable().NotEmpty(),
		// The questions as shown, with the answer key.
		field.JSON("questions", []cbt.Shown{}).Immutable().SchemaType(jsonb),
		// Question id -> the answer given.
		field.JSON("answers", map[string]cbt.Given{}).SchemaType(jsonb),
		field.Time("started_at").Immutable(),
		field.Time("finished_at").Optional().Nillable(),
	}
}

func (CbtRound) Indexes() []ent.Index {
	return []ent.Index{index.Fields("user_id", "started_at")}
}
