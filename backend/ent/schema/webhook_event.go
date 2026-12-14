package schema

import (
	"entgo.io/ent"
	"entgo.io/ent/dialect/entsql"
	"entgo.io/ent/schema"
	"entgo.io/ent/schema/field"
	"entgo.io/ent/schema/index"
)

// WebhookEvent is a Neon Auth webhook already handled, keyed by Neon's event id, so a retried
// delivery is acknowledged without acting twice. Rows older than 24 hours are pruned.
type WebhookEvent struct{ ent.Schema }

func (WebhookEvent) Annotations() []schema.Annotation {
	return []schema.Annotation{entsql.Annotation{Table: "webhook_event"}}
}

func (WebhookEvent) Fields() []ent.Field {
	return []ent.Field{
		field.Text("id").Immutable().NotEmpty().Comment("Neon event id"),
		field.Time("received_at").Immutable(),
	}
}

func (WebhookEvent) Indexes() []ent.Index {
	return []ent.Index{
		index.Fields("received_at").StorageKey("webhook_event_received"),
	}
}
