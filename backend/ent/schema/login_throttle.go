package schema

import (
	"entgo.io/ent"
	"entgo.io/ent/dialect/entsql"
	"entgo.io/ent/schema"
	"entgo.io/ent/schema/field"
)

// LoginThrottle counts failed passwords, keyed by an HMAC of the normalised email (whether or not
// the account exists) or of the client IP.
//
// Key choice: the HMAC itself is the primary key, as before. ent calls it "id" in Go; the column
// stays "key" (bytea). There is no surrogate id: every access is by key, and an upsert on the
// primary key is what keeps one row per key.
type LoginThrottle struct{ ent.Schema }

func (LoginThrottle) Annotations() []schema.Annotation {
	return []schema.Annotation{entsql.Annotation{Table: "login_throttle"}}
}

func (LoginThrottle) Fields() []ent.Field {
	return []ent.Field{
		field.Bytes("id").StorageKey("key").Immutable().NotEmpty(),
		field.Int("failures"),
		field.Time("last_failed_at"),
		field.Time("locked_until").Optional().Nillable(),
	}
}
