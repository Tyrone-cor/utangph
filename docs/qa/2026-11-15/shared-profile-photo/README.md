# Account-linked profile photo regression

The creditor/debtor cards used account avatars from the shared-debt response. An existing photo saved in the signed-in user's workspace was absent from that response, so these cards still showed initials while the header showed a photo.

The shared ledger now resolves the signed-in account's photo from the same current profile source as the header, matching the account ID. Other accounts keep their own returned photos or initials. This display does not publish the workspace photo or mutate shared API data. Manual contacts without a photo also retain initials.

Four regressions cover the signed-in creditor and debtor roles, a counterparty with its own photo, and changing the workspace photo before reopening a shared debt. All 144 web tests and 340 Laravel tests pass. The web build, TypeScript, Pint, Rector, PHPStan and Legible checks pass.

A real isolated Edge session signed in to a synthetic local account with a workspace photo and no public avatar, opened recent activity and the shared-debt dialog, and confirmed that the creditor image loaded. The other synthetic account had no photo and retained initials. Reloading preserved the loaded creditor photo. No browser exceptions occurred. The test debt, accounts and login token were removed afterward; existing account data was not changed.

![Verified creditor photo with a synthetic test account](creditor-photo.png)
