# Profile photo updates

Private workspace and public account photos now share a 5 MB (5,242,880 byte) limit for JPEG, PNG and WebP images. The private picker previews the selected photo before saving. Both pickers wait for the photo to finish loading, report read failures, and ignore stale reads. Avatar images reset when their source changes so a previous failed image cannot keep a replacement invisible.

The API validates the decoded byte count and actual image content. The workspace retains its existing document budget separately from the profile photo. Receipt attachments retain their 600 KB limit, with binary lengths counted in bytes. A new migration expands public-avatar storage for supported databases; it has been applied locally. Production PHP accepts 16 MB requests to allow for base64 encoding and workspace content.

Validation completed:

- 340 Laravel tests passed, including 5 MB persistence, rejection at one byte over the limit, malformed images, and OpenAPI contracts.
- 135 web tests passed, including picker previews, save behavior, oversized files, read errors, and out-of-order reads.
- Web TypeScript checking and production build passed.
- Pint, Rector and PHPStan passed. Legible scored the generated API specification 100 with no errors or warnings.
- Real HTTP requests saved and reloaded 5 MB photos through both private and public profile endpoints on the local API.

Checks used the user-approved Herd PHP 8.5 executable and its bundled OpenSSL configuration. PHPUnit configures a 512 MB memory limit for the larger request, encryption and response fixtures. The live HTTP check exposed an inaccessible default PHP temporary directory; the local API on port 8000 was restarted with a writable project temporary directory, 16 MB request capacity and 256 MB memory. Temporary test accounts and tokens were removed, and the isolated port 8001 test server was stopped. No existing account was changed.
