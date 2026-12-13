package mail

// Builders for each email. Links are always built by the caller from PUBLIC_ORIGIN, never from
// the request's Host header. Wording is UK English, sentence case, like the site.

const ignore = "If you didn’t ask for this, you can ignore this email."

func VerifyCode(to, code string) Message {
	return Message{To: to, Kind: KindVerifyCode, Subject: "Your Drive Equals Balance code",
		Heading: "Your verification code",
		Paras:   []string{"Enter this code to finish setting up your Drive Equals Balance account."},
		Code:    code,
		Note:    "The code expires in 10 minutes. " + ignore}
}

func AlreadyRegistered(to, origin string) Message {
	return Message{To: to, Kind: KindAlreadyRegistered, Subject: "You already have an account",
		Heading: "You already have an account",
		Paras:   []string{"Someone (hopefully you) tried to sign up with this address, but it already has a Drive Equals Balance account."},
		Link:    origin + "/login/", Button: "Log in",
		Links: []Link{{"Forgotten your password? Reset it", origin + "/forgot-password/"}},
		Note:  "If it wasn’t you, you can ignore this email. Nothing has changed on your account."}
}

func InviteOnly(to string) Message {
	return Message{To: to, Kind: KindInviteOnly, Subject: "Drive Equals Balance members: invite only for now",
		Heading: "Members sign-up is invite-only for now",
		Paras: []string{
			"Thanks for your interest in the Drive Equals Balance members area.",
			"Sign-up is invite-only at the moment. We’ll email you when it opens to everyone.",
		}}
}

func ResetLink(to, link string) Message {
	return Message{To: to, Kind: KindResetLink, Subject: "Reset your Drive Equals Balance password",
		Heading: "Reset your password",
		Paras:   []string{"Use the button below within 30 minutes to choose a new password."},
		Link:    link, Button: "Choose a new password",
		Note: ignore + " Your password won’t change."}
}

func PasswordChanged(to, origin string) Message {
	return Message{To: to, Kind: KindPasswordChanged, Subject: "Your password was changed",
		Heading: "Your password was changed",
		Paras:   []string{"The password for your Drive Equals Balance account was just changed, and your other devices were logged out."},
		Link:    origin + "/forgot-password/", Button: "This wasn’t me: reset my password",
		Note: "If you made this change, there’s nothing else to do."}
}

func AccountLocked(to, origin string) Message {
	return Message{To: to, Kind: KindAccountLocked, Subject: "Sign-in locked for 15 minutes",
		Heading: "Sign-in paused for 15 minutes",
		Paras: []string{
			"There were too many wrong passwords for your account, so we’ve paused sign-in for 15 minutes to keep it safe.",
			"You can reset your password at any time, even while sign-in is paused.",
		},
		Link: origin + "/forgot-password/", Button: "Reset my password",
		Note: "If it wasn’t you trying to log in, resetting your password is a good idea."}
}

func AccountDeleted(to string) Message {
	return Message{To: to, Kind: KindAccountDeleted, Subject: "Your account was deleted",
		Heading: "Your account was deleted",
		Paras: []string{
			"Your Drive Equals Balance account and its data, including your progress, have been deleted.",
			"You’re welcome back any time: the free lessons on the site and YouTube are still there.",
		}}
}

// Samples is one of each email with stand-in values, for previews and tests.
func Samples(origin string) []Message {
	const to = "rider@example.com"
	return []Message{
		VerifyCode(to, "482913"),
		AlreadyRegistered(to, origin),
		InviteOnly(to),
		ResetLink(to, origin+"/reset-password/#token=sample-token"),
		PasswordChanged(to, origin),
		AccountLocked(to, origin),
		AccountDeleted(to),
	}
}
