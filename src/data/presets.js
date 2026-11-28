export const INCIDENT_PRESETS = [
  {
    id: 'aws-db-leak',
    label: 'Node/API Crash + Exposed Credentials',
    summary: 'Application panic log containing AWS keys, PostgreSQL URI, and private VPC IP.',
    content: `2026-11-28T14:22:09Z ERROR [api-gateway-prod] Database connection pool exhausted on node 10.42.8.19:5432
DATABASE_URL=postgres://svc_orders:P@ssw0rdProd99!@10.42.8.19:5432/orders_db?sslmode=require
AWS_ACCESS_KEY_ID=AKIAIOSFODNN7EXAMPLE
AWS_SECRET_ACCESS_KEY=wJalrXUtnFEMI/K7MDENG/bPxRfiCYEXAMPLEKEY
Authorization: Bearer eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.examplepayload.signature123
FATAL: remaining connection slots are reserved for non-replication superuser connections
at PgPool.connect (/srv/app/dist/db/pool.js:84:15)
Process exited with status 1 (restart loop #4 in 90s)`,
  },
  {
    id: 'nginx-502',
    label: 'Nginx 502 Bad Gateway + Upstream Config',
    summary: 'Reverse proxy error paired with private upstream IP and JWT signing secret.',
    content: `2026/11/28 19:14:51 [error] 4128#4128: *8912 connect() failed (111: Connection refused) while connecting to upstream, client: 172.16.24.102, server: api.internal.local, request: "POST /v1/auth/token HTTP/1.1", upstream: "http://192.168.100.45:8080/v1/auth/token"

# /etc/nginx/conf.d/upstream.conf
upstream auth_backend {
    server 192.168.100.45:8080 max_fails=3 fail_timeout=10s;
    # JWT_SIGNING_SECRET=prod_hs256_98f2a1c4b7e0d3f1a8
}
proxy_read_timeout 5s;`,
  },
  {
    id: 'cisco-ospf',
    label: 'Cisco OSPF Neighbor Flap + ACL Drop',
    summary: 'Router syslog and OSPF interface config with authentication key and RFC1918 subnets.',
    content: `%OSPF-5-ADJCHG: Process 10, Nbr 172.16.4.1 on GigabitEthernet0/1 from FULL to DOWN, Neighbor Down: Dead timer expired
%SEC-6-IPACCESSLOGP: list EDGE_IN denied tcp 192.168.50.14(51422) -> 10.10.1.254(22), 14 packets

interface GigabitEthernet0/1
 description UPLINK-CORE-SW2
 ip address 172.16.4.2 255.255.255.252
 ip ospf authentication message-digest
 ip ospf message-digest-key 1 md5 NetOpsKey2026!
 ip ospf hello-interval 5
 ip ospf dead-interval 15
! Remote peer expected dead-interval 40`,
  },
];
