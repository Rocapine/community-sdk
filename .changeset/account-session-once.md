---
"@rocapine/community-core": patch
---

**One `account-session` call at launch, not two.** When a launch already signed in to the host ran `accountSignedIn()` beside the startup identity check, the sign-in waited for the check and then called `account-session` again to confirm the account the check had just opened (about a second more, and a step closer to the rate limit). It now reads the session once the check lands and stops there when it is that account. A switch to another account is still `accountSignedOut()` then `accountSignedIn()`.
