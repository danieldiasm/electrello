import { networkInterfaces } from 'os'
import type { NetworkInterfaceOption } from '@shared/types'

const TELLO_SUBNET_PREFIX = '192.168.10.'

/**
 * Lists active, non-internal IPv4 network interfaces so the user can bind
 * Tello UDP traffic to a specific Wi-Fi adapter (e.g. USB Wi-Fi dongle)
 * while keeping Ethernet or another NIC for internet access.
 */
export function listNetworkInterfaces(): NetworkInterfaceOption[] {
  const raw = networkInterfaces()
  const results: NetworkInterfaceOption[] = []

  for (const [name, entries] of Object.entries(raw)) {
    if (!entries) continue
    for (const entry of entries) {
      if (entry.family !== 'IPv4' || entry.internal) continue
      results.push({
        name,
        address: entry.address,
        netmask: entry.netmask,
        cidr: entry.cidr ?? null,
        mac: entry.mac,
        isTelloSubnet: entry.address.startsWith(TELLO_SUBNET_PREFIX)
      })
    }
  }

  // Put interfaces on the Tello 192.168.10.x subnet first, then sort by name.
  results.sort((a, b) => {
    if (a.isTelloSubnet !== b.isTelloSubnet) {
      return a.isTelloSubnet ? -1 : 1
    }
    return a.name.localeCompare(b.name)
  })

  return results
}
