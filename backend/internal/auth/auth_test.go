package auth

import (
	"context"
	"slices"
	"strings"
	"testing"
)

var fast = Params{Memory: 64, Time: 1, Threads: 1}

func TestHashRoundTripPHC(t *testing.T) {
	h := NewHasher(fast, 2)
	ctx := context.Background()
	phc, err := h.Hash(ctx, "correct battery horse staple pony")
	if err != nil {
		t.Fatal(err)
	}
	if !strings.HasPrefix(phc, "$argon2id$v=19$m=64,t=1,p=1$") || strings.Count(phc, "$") != 5 {
		t.Fatalf("not a PHC argon2id string: %s", phc)
	}
	ok, rehash, err := h.Verify(ctx, phc, "correct battery horse staple pony")
	if err != nil || !ok || rehash {
		t.Fatalf("verify right password: ok=%v rehash=%v err=%v", ok, rehash, err)
	}
	ok, _, err = h.Verify(ctx, phc, "correct battery horse staple pon")
	if err != nil || ok {
		t.Fatalf("verify wrong password: ok=%v err=%v", ok, err)
	}
	other, _ := h.Hash(ctx, "correct battery horse staple pony")
	if other == phc {
		t.Fatal("two hashes of the same password are equal: salt not random")
	}
}

func TestVerifyDoesNotTruncate(t *testing.T) {
	h := NewHasher(fast, 1)
	ctx := context.Background()
	long := strings.Repeat("abcdefgh", 16) // 128 bytes, past bcrypt's 72
	phc, _ := h.Hash(ctx, long)
	if ok, _, _ := h.Verify(ctx, phc, long[:127]+"X"); ok {
		t.Fatal("a password differing only in its last byte verified")
	}
}

func TestVerifyNormalisesNFC(t *testing.T) {
	h := NewHasher(fast, 1)
	ctx := context.Background()
	composed := "café au lait every morning"    // é as one code point
	decomposed := "café au lait every morning" // e + combining acute
	phc, _ := h.Hash(ctx, composed)
	if ok, _, _ := h.Verify(ctx, phc, decomposed); !ok {
		t.Fatal("NFC and NFD forms of the same password should verify")
	}
}

func TestRehashWhenParamsChange(t *testing.T) {
	ctx := context.Background()
	old := NewHasher(fast, 1)
	phc, _ := old.Hash(ctx, "a perfectly fine passphrase")
	cur := NewHasher(Params{Memory: 128, Time: 2, Threads: 1}, 1)
	ok, rehash, err := cur.Verify(ctx, phc, "a perfectly fine passphrase")
	if err != nil || !ok || !rehash {
		t.Fatalf("ok=%v rehash=%v err=%v, want ok and rehash", ok, rehash, err)
	}
	if _, rehash, _ := cur.Verify(ctx, phc, "wrong wrong wrong wrong"); rehash {
		t.Fatal("rehash must only be suggested after a successful verify")
	}
}

func TestBadHashesRejected(t *testing.T) {
	h := NewHasher(fast, 1)
	ctx := context.Background()
	good, _ := h.Hash(ctx, "a perfectly fine passphrase")
	for _, bad := range []string{
		"",
		"plaintext",
		strings.Replace(good, "argon2id", "argon2i", 1),
		strings.Replace(good, "v=19", "v=16", 1),
		strings.Replace(good, "m=64", "m=abc", 1),
		strings.Replace(good, "t=1", "t=0", 1),
		good[:strings.LastIndex(good, "$")] + "$!!!",
		"$2b$12$abcdefghijklmnopqrstuuabcdefghijklmnopqrstuvwxyz01234",
	} {
		if _, _, err := h.Verify(ctx, bad, "a perfectly fine passphrase"); err == nil {
			t.Errorf("Verify(%q) accepted a malformed hash", bad)
		}
	}
}

func TestVerifyDummyNeverSucceeds(t *testing.T) {
	h := NewHasher(fast, 1)
	if err := h.VerifyDummy(context.Background(), "dummy password used to equalise timing for unknown emails"); err != nil {
		t.Fatal(err)
	}
}

func TestHasherBusy(t *testing.T) {
	h := NewHasher(fast, 1)
	h.wait = 1
	h.sem <- struct{}{} // occupy the only slot
	if _, err := h.Hash(context.Background(), "x"); err != ErrBusy {
		t.Fatalf("err = %v, want ErrBusy", err)
	}
}

func TestPolicyTable(t *testing.T) {
	long128 := ""
	for i := 0; len([]rune(long128)) < 128; i++ {
		long128 += string(rune('a'+i%26)) + string(rune('A'+(i*7)%26))
	}
	long128 = string([]rune(long128)[:128])
	p := DefaultPolicy
	const email = "sam.rider+bikes@example.com"
	cases := []struct {
		name, pw string
		want     []string
	}{
		{"14 code points", "abcdefghijk mn", []string{ReasonTooShort}},
		{"15 code points", "abcdefghijk mno", nil},
		{"15 with emoji counted as code points", "🏍️ ride safe now", nil},
		{"128 code points", long128, nil},
		{"129 code points", long128 + "z", []string{ReasonTooLong}},
		{"no composition rules", "all lowercase words here", nil},
		{"spaces allowed", "the quick brown fox jumps", nil},
		{"blocklisted", "passwordpassword", []string{ReasonCommon}},
		{"blocklisted any case", "PasswordPassword", []string{ReasonCommon}},
		{"blocklisted with spaces", "correct horse battery staple", []string{ReasonCommon}},
		{"blocklisted without spaces", "correcthorsebatterystaple", []string{ReasonCommon}},
		{"repeated char", "aaaaaaaaaaaaaaaa", []string{ReasonCommon}},
		{"repeated chunk", "abcabcabcabcabcabc", []string{ReasonCommon}},
		{"sequence", "abcdefghijklmnopq", []string{ReasonCommon}},
		{"descending letters", "zyxwvutsrqponmlkj", []string{ReasonCommon}},
		{"site name", "driveequalsbalance", []string{ReasonCommon}},
		{"site name with digits", "DriveEqualsBalance2026", []string{ReasonCommon}},
		{"contains local part", "my name is sam.rider ok", []string{ReasonContainsEmail}},
		{"contains local part before +tag", "hello sam.rider friends", []string{ReasonContainsEmail}},
		{"contains whole email", "x sam.rider+bikes@example.com", []string{ReasonContainsEmail}},
		{"short and common", "aaaaaaa", []string{ReasonTooShort, ReasonCommon}},
	}
	for _, c := range cases {
		got := p.Check(c.pw, email)
		if !slices.Equal(got, c.want) {
			t.Errorf("%s: Check(%q) = %v, want %v", c.name, c.pw, got, c.want)
		}
	}
}

func TestPolicyShortLocalPartIgnored(t *testing.T) {
	if got := DefaultPolicy.Check("jo is riding to work today", "jo@example.com"); len(got) != 0 {
		t.Fatalf("2-character local part should not trigger contains_email: %v", got)
	}
}

func TestPolicyCountsNFC(t *testing.T) {
	// 14 composed characters typed as 15 code points in NFD: NFC makes it 14, so too short.
	nfd := "café café cafe"
	if got := DefaultPolicy.Check(nfd, ""); !slices.Equal(got, []string{ReasonTooShort}) {
		t.Fatalf("Check(NFD) = %v, want too_short after NFC", got)
	}
}
