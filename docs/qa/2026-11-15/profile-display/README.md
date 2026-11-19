# Profile display consistency

Saved workspace photos appear in the header, mobile profile navigation, settings, and the user's group membership and contribution rows. When no private photo is set, these surfaces display the current public account photo. Public account cards and the native account screen display the public photo and display name returned by the authenticated session. Photo display never writes a private photo to the public account.

The shared web avatar component uses explicit image sources and falls back to initials when a photo is missing or fails. Demo portraits are assigned in sample data rather than inferred from real users' names. Search results, group settlements and reminders now pass along available contact photos instead of silently falling back to initials.

All 140 web tests passed, including saving a photo, navigating between profile surfaces, reloading, public identity refreshes, and failed-image recovery. Web production build, web and mobile TypeScript checks, Pint, Rector, PHPStan, 340 Laravel tests and the Legible OpenAPI check passed. Native rendering was type checked; no physical-device session was run.
