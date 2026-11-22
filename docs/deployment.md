# Deployment

Kit ships a `Dockerfile` for a production image: Laravel Octane on
[FrankenPHP](https://frankenphp.dev), running as a non-root user on port 8000. CI builds it and
boots it with production settings on every push, so a change that breaks the image fails before it
reaches you.

You do not have to use it. Kit is a Laravel application and deploys anywhere Laravel does,
including Laravel Cloud and Forge. Most of this page applies either way, since you still need the
same processes, environment and release step.

## What runs

| Process | Command | Why |
| --- | --- | --- |
| Web | the image's default | Serves the API |
| Queue worker | `php artisan queue:work --queue=push,default` | Sends push alerts, emails and webhook deliveries |
| Scheduler | `php artisan schedule:work` | Queues due reminders every minute and prunes webhook events daily |

All three run from the same image:

```bash
docker build -t my-api .

docker run -p 8000:8000 --env-file .env.production my-api
docker run --env-file .env.production my-api php artisan queue:work --queue=push,default
docker run --env-file .env.production my-api php artisan schedule:work
```

Forget the worker and nobody receives a verification email or a webhook. Nothing errors either,
which makes it an easy one to miss.

Automatic reminders require the scheduler and a worker consuming `default`, as well as `push` for
mobile alerts. Run migrations before starting the new release. Use a persistent queue and a shared
cache (the database defaults work); scheduler and job locks coordinate multiple servers. The VS Code
development tasks start both the queue worker and scheduler when the workspace opens.

`reminders:dispatch` scans the indexed reminder table every minute, so delivery begins at the first
tick at or after the saved instant. Overdue records are picked up after downtime without either app
being open. Job retries and repeated scheduler ticks reuse the same notification. A recovery scan also
requeues reminder push work interrupted after the in-app notification committed; per-device delivery
records suppress repeat alerts. Monitor `failed_jobs` and the `debt.reminder.delivery_failed` audit event.

Reminder instants are stored in UTC with an IANA display time zone. New schedules require a future
ISO 8601 instant with an explicit offset; the apps resolve the selected zone and reject skipped or
ambiguous daylight-saving times. Pending reminders can be edited, cancelled or sent now with revision
checks. Settled/inactive debts and unverified accounts cancel a pending delivery. The existing hourly
limit per debt defers a scheduled reminder until the limit expires, preserving its original schedule.
The recipient's in-app feed is durable while offline; Expo/FCM/APNs deliver permitted device alerts
without the app running. Push still requires the credentials described in the mobile setup guide.
The PostgreSQL connection explicitly uses UTC to preserve those instants across database time zones.
Both apps refresh status on focus/resume and every 30 seconds while active. Delivery normally starts
within the next minute, plus queue/provider latency.

## The image

Dependencies are installed without dev packages, from the same `composer.lock` Vet audited in CI,
with a classmap-authoritative autoloader. `docker/php.ini` tunes OPcache for production and turns
off timestamp checks, since the code never changes inside a running container. Logs go to `stderr`
for your platform to collect, and the health check hits `/up` every 30 seconds.

On start, `docker/entrypoint.sh` runs `php artisan optimize`, which caches config, routes and
events from the environment the container was given, and then starts Octane. Pass a command, as
the worker does, and it runs that instead.

These variables tune Octane:

| Variable | Default | Effect |
| --- | --- | --- |
| `PORT` | `8000` | The port to listen on |
| `OCTANE_WORKERS` | `auto` | PHP workers; `auto` leaves the count to Octane |
| `OCTANE_MAX_REQUESTS` | `500` | Requests a worker serves before it is replaced |

## Environment

Production refuses to boot without the settings that depend on your deployment. At minimum:

```dotenv
APP_ENV=production
APP_KEY=base64:...
APP_DEBUG=false
APP_URL=https://api.example.com

SECURITY_FORCE_HTTPS=true
TRUSTED_HOSTS=api.example.com
CORS_ALLOWED_ORIGINS=https://app.example.com

DB_CONNECTION=pgsql
DB_HOST=...
DB_DATABASE=...
DB_USERNAME=...
DB_PASSWORD=...

QUEUE_CONNECTION=database
MAIL_MAILER=smtp
```

The image has the MySQL and PostgreSQL drivers as well as SQLite.
[Security](security.md#what-production-requires) explains each check, and
[Configuration](configuration.md) lists every variable.

Put TLS in front of the container, at a load balancer or proxy, and forward `X-Forwarded-Proto`.
Check `TRUSTED_PROXIES` against your network too, because the default trusts whatever connects
directly.

## Releasing

Run migrations as a release step, once, before the new containers take traffic:

```bash
docker run --env-file .env.production my-api php artisan migrate --force
```

Then replace the web, worker and scheduler containers. Workers in particular have to be restarted
on every release, or they carry on running the old code.

## Writing code that is safe under Octane

Octane keeps the application in memory between requests. That is where its speed comes from, and
it is also how state leaks from one request into the next. Three rules keep that from happening:

- Keep request state out of singletons and static properties. Use `scoped()` bindings, which Octane
  resets for each request; api-toolbox binds its request ID and trace context that way.
- Resolve request state when the request is served, not in a closure that captured the application
  at boot. Octane serves each request from a sandboxed copy of the application, so use
  `Container::getInstance()` or the helpers inside such a closure, not a `$this->app` captured in a
  service provider.
- Dev packages are not in the image. Config that refers to one, as `config/scribe.php` does, must
  return early when the package is missing, or the image fails to boot. CI catches this.

`php artisan serve` does not run Octane, so a leak will not show up locally. When you change
anything that holds state, build and run the image.
