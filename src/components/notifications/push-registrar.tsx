'use client'

import { useEffect } from 'react'
import { savePushSubscription } from '@/actions/push'
import { pushSupported, registerAndSubscribe } from '@/lib/push-client'

/**
 * Keeps this device's push subscription alive. Subscribing used to happen only
 * on the notifications page, and only while permission was still 'default', so
 * a device that granted permission and later lost its subscription (browser
 * expiry, cleared data, re-installed PWA) never got another one — the app kept
 * writing in-app notifications and no phone ever buzzed.
 */
export function PushRegistrar() {
  useEffect(() => {
    if (!pushSupported() || Notification.permission !== 'granted') return
    if (sessionStorage.getItem('push-synced')) return

    registerAndSubscribe()
      .then(sub => savePushSubscription(JSON.parse(JSON.stringify(sub))))
      .then(() => sessionStorage.setItem('push-synced', '1'))
      .catch(err => console.error('Push re-subscribe failed:', err))
  }, [])

  return null
}
