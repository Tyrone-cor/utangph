self.addEventListener('push', event => {
    let message;
    try { message = event.data?.json(); } catch { return; }
    if (!message || typeof message.title !== 'string' || typeof message.data?.debt_id !== 'string') return;
    const data = {notification_id: message.data.notification_id, debt_id: message.data.debt_id};
    event.waitUntil(self.registration.showNotification(message.title, {body: message.body, tag: message.tag, data, icon: '/favicon.svg'}));
});
self.addEventListener('notificationclick', event => {
    event.notification.close();
    const id = event.notification.data?.debt_id;
    if (typeof id !== 'string' || !/^[0-9A-HJKMNP-TV-Z]{26}$/i.test(id)) return;
    const url = new URL('/utang/linked-' + id, self.location.origin).href;
    event.waitUntil((async () => {
        const windows = await self.clients.matchAll({type: 'window', includeUncontrolled: true});
        const target = windows.find(client => new URL(client.url).origin === self.location.origin);
        if (target) { await target.navigate(url); await target.focus(); }
        else await self.clients.openWindow(url);
    })());
});
