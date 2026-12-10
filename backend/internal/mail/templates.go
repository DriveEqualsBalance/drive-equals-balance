package mail

// Builders for each email. Links are always built by the caller from PUBLIC_ORIGIN, never from
// the request's Host header.

func VerifyCode(to, code string) Message {
	return Message{To: to, Kind: KindVerifyCode, Subject: "Your Drive Equals Balance code", Code: code,
		Body: "Your verification code is " + code + ". It expires in 10 minutes. If you didn't ask for it, ignore this email."}
}

func AlreadyRegistered(to, origin string) Message {
	return Message{To: to, Kind: KindAlreadyRegistered, Subject: "You already have an account",
		Body: "Someone (hopefully you) tried to sign up with this address. You already have an account: sign in at " +
			origin + "/login/ or reset your password at " + origin + "/forgot-password/. If it wasn't you, you can ignore this email."}
}

func InviteOnly(to string) Message {
	return Message{To: to, Kind: KindInviteOnly, Subject: "Drive Equals Balance members: invite only for now",
		Body: "Thanks for your interest. Sign-up is invite-only at the moment; we'll email you when it opens."}
}

func ResetLink(to, link string) Message {
	return Message{To: to, Kind: KindResetLink, Subject: "Reset your Drive Equals Balance password", Link: link,
		Body: "Use this link within 30 minutes to choose a new password. If you didn't ask for it, ignore this email."}
}

func PasswordChanged(to string) Message {
	return Message{To: to, Kind: KindPasswordChanged, Subject: "Your password was changed",
		Body: "Your password was just changed and your other devices were signed out. If this wasn't you, reset your password now."}
}

func AccountLocked(to, origin string) Message {
	return Message{To: to, Kind: KindAccountLocked, Subject: "Sign-in locked for 15 minutes",
		Body: "There were too many wrong passwords for your account, so we've paused sign-in for 15 minutes. " +
			"You can reset your password at any time: " + origin + "/forgot-password/"}
}

func AccountDeleted(to string) Message {
	return Message{To: to, Kind: KindAccountDeleted, Subject: "Your account was deleted",
		Body: "Your Drive Equals Balance account and its data have been deleted."}
}
