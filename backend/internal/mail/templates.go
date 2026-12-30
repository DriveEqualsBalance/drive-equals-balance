package mail

import (
	"fmt"
	"time"
)

// Builders for each email. Links are built by the caller (our own from PUBLIC_ORIGIN, never from
// the request's Host header; a sign-in link is Neon Auth's, from its signed webhook). Wording is
// UK English, sentence case, like the site.

const ignore = "If you didn’t ask for this, you can ignore this email."

// SignInLink is the email with Neon Auth's one-time sign-in link, when its expiry is unknown.
func SignInLink(to, link string) Message { return SignInLinkExpiring(to, link, 0) }

// SignInLinkExpiring is SignInLink saying how long the link lasts: expiresIn rounded to whole
// minutes, or "soon" if that is under a minute (unknown, or already past).
func SignInLinkExpiring(to, link string, expiresIn time.Duration) Message {
	expiry := "soon"
	switch mins := int(expiresIn.Round(time.Minute) / time.Minute); {
	case mins == 1:
		expiry = "in 1 minute"
	case mins > 1:
		expiry = fmt.Sprintf("in %d minutes", mins)
	}
	return Message{To: to, Kind: KindSignInLink, Subject: "Your sign-in link for Drive Equals Balance",
		Heading: "Sign in to Drive Equals Balance",
		Paras: []string{
			"Use the button below to sign in to My ride at Drive Equals Balance.",
			"The link works once and expires " + expiry + ".",
		},
		Link: link, Button: "Sign in",
		Note: ignore + " Nobody can sign in without this link."}
}

func InviteOnly(to string) Message {
	return Message{To: to, Kind: KindInviteOnly, Subject: "Drive Equals Balance members: invite only for now",
		Heading: "Members sign-up is invite-only for now",
		Paras: []string{
			"Thanks for your interest in My ride, the Drive Equals Balance members area.",
			"Sign-up is invite-only at the moment. We’ll email you when it opens to everyone.",
		}}
}

func AccountDeleted(to string) Message {
	return Message{To: to, Kind: KindAccountDeleted, Subject: "Your account was deleted",
		Heading: "Your account was deleted",
		Paras: []string{
			"Your Drive Equals Balance account and its data, including your progress, Pass Plan and theory test results, have been deleted.",
			"You’re welcome back any time: the free lessons on the site and YouTube are still there.",
		}}
}

// Samples is one of each email with stand-in values, for previews and tests.
func Samples(origin string) []Message {
	const to = "rider@example.com"
	return []Message{
		SignInLinkExpiring(to, origin+"/auth/magic-link/verify?token=sample-token", 15*time.Minute),
		InviteOnly(to),
		AccountDeleted(to),
	}
}
