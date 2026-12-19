package schema

import (
	"entgo.io/ent"
	"entgo.io/ent/dialect/entsql"
	"entgo.io/ent/schema"
	"entgo.io/ent/schema/field"
	"entgo.io/ent/schema/index"
)

// EmailSend records one email sent to an address (HMAC of the normalised email), for the
// 5-per-hour cap.
//
// Key choice: the original table had no primary key (an address has many rows). ent needs an id, so
// this table gets a surrogate bigint identity column "id" that nothing reads; lookups go through
// the email_sends_key (key, sent_at) index as before.
type EmailSend struct{ ent.Schema }

func (EmailSend) Annotations() []schema.Annotation {
	return []schema.Annotation{entsql.Annotation{Table: "email_sends"}}
}

func (EmailSend) Fields() []ent.Field {
	return []ent.Field{
		field.Int64("id").Immutable(),
		field.Bytes("key").Immutable().NotEmpty(),
		field.Time("sent_at").Immutable(),
	}
}

func (EmailSend) Indexes() []ent.Index {
	return []ent.Index{
		index.Fields("key", "sent_at").StorageKey("email_sends_key"),
	}
}
