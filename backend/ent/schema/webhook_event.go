package schema

import (
	"entgo.io/ent"
	"entgo.io/ent/dialect/entsql"
	"entgo.io/ent/schema"
	"entgo.io/ent/schema/field"
	"entgo.io/ent/schema/index"
)

// WebhookEvent is a Neon Auth webhook being handled or already handled, keyed by Neon's event id,
// so a retried delivery is acknowledged without acting twice. state is pending while one delivery
// is sending (received_at is when it claimed the row; a pending row older than 30 seconds is
// abandoned and may be claimed again) and sent once it is handled (sent, or not sent because of
// the quota). A failed send deletes the row. Rows older than 24 hours are pruned.
type WebhookEvent struct{ ent.Schema }

func (WebhookEvent) Annotations() []schema.Annotation {
	return []schema.Annotation{entsql.Annotation{Table: "webhook_event"}}
}

func (WebhookEvent) Fields() []ent.Field {
	return []ent.Field{
		field.Text("id").Immutable().NotEmpty().Comment("Neon event id"),
		field.Time("received_at").Comment("when the row was (last) claimed"),
		field.Enum("state").Values("pending", "sent").Default("pending"),
	}
}

func (WebhookEvent) Indexes() []ent.Index {
	return []ent.Index{
		index.Fields("received_at").StorageKey("webhook_event_received"),
	}
}
