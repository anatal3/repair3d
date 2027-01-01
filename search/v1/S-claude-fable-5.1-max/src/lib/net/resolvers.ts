// Domestic resolvers only. List assembled from MiravaOrg/Mirava
// (mirrors_list.yaml, dns_servers section) and the chabokan "resources" page.
// "system" = whatever /etc/resolv.conf (NetworkManager) provides on the ZBook.
export interface ResolverDef {
  name: string;
  servers: string[]; // empty => system resolver
}

export const DEFAULT_RESOLVERS: ResolverDef[] = [
  { name: "system", servers: [] },
  { name: "Shecan", servers: ["178.22.122.100", "185.51.200.2"] },
  { name: "Electro", servers: ["78.157.42.100", "78.157.42.101"] },
  { name: "Radar", servers: ["10.202.10.10", "10.202.10.11"] },
  { name: "403.online", servers: ["10.202.10.202", "10.202.10.102"] },
  { name: "Begzar", servers: ["185.55.226.26", "185.55.225.25"] },
  { name: "DNS Pro", servers: ["87.107.110.109", "87.107.110.110"] },
  { name: "TCI", servers: ["217.218.127.127", "217.218.155.155"] },
  { name: "Asiatech", servers: ["185.98.113.113", "185.98.114.114"] },
  { name: "Pishgaman", servers: ["5.202.100.100", "5.202.100.101"] },
  { name: "SefrOYek", servers: ["45.9.252.80", "45.9.253.53"] },
];

/** Known filtering (block page) network: 10.10.34.0/24 — fingerprint used by hatamiarash7/CheckFiltering. */
export function isFilteredIp(ip: string): boolean {
  return /^10\.10\.34\.\d{1,3}$/.test(ip);
}

export function isPrivateOrLocal(ip: string): boolean {
  return (
    /^127\./.test(ip) ||
    /^10\./.test(ip) ||
    /^192\.168\./.test(ip) ||
    /^172\.(1[6-9]|2\d|3[01])\./.test(ip) ||
    ip === "::1" ||
    ip === "0.0.0.0"
  );
}

export function isIpLiteral(host: string): boolean {
  return /^\d{1,3}(\.\d{1,3}){3}$/.test(host) || host.includes(":");
}
