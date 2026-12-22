package main

import (
	"crypto/ecdsa"
	"crypto/elliptic"
	"crypto/rand"
	"crypto/tls"
	"crypto/x509"
	"crypto/x509/pkix"
	"encoding/pem"
	"errors"
	"math/big"
	"net"
	"os"
	"path/filepath"
	"slices"
	"strings"
	"time"
)

// ใบรับรองของระบบนี้ออกเองในเครื่องแม่ เครื่องลูกติดตั้ง ca.crt ครั้งเดียว
// CA จำกัดไว้ให้รับรองได้เฉพาะชื่อเครื่องแม่และ IP วงภายใน จึงใช้ปลอมเว็บอื่นไม่ได้

var privateNets = func() (L []*net.IPNet) {
	for _, c := range []string{"10.0.0.0/8", "172.16.0.0/12", "192.168.0.0/16", "169.254.0.0/16", "127.0.0.0/8"} {
		_, n, _ := net.ParseCIDR(c)
		L = append(L, n)
	}
	return
}()

func isPrivate(ip net.IP) bool {
	return ip.IsLoopback() || slices.ContainsFunc(privateNets, func(n *net.IPNet) bool { return n.Contains(ip) })
}

func hostName() string {
	h, _ := os.Hostname()
	h, _, _ = strings.Cut(strings.ToLower(h), ".")
	if h == "" {
		h = "localhost"
	}
	return h
}

func lanIPs() (L []net.IP) {
	ifs, _ := net.Interfaces()
	for _, i := range ifs {
		if i.Flags&net.FlagUp == 0 || i.Flags&net.FlagLoopback != 0 {
			continue
		}
		as, _ := i.Addrs()
		for _, a := range as {
			if n, ok := a.(*net.IPNet); ok && n.IP.To4() != nil && isPrivate(n.IP) && !n.IP.IsLinkLocalUnicast() {
				L = append(L, n.IP.To4())
			}
		}
	}
	return
}

func readPair(crt, key string) (*x509.Certificate, *ecdsa.PrivateKey, error) {
	p, err := tls.LoadX509KeyPair(crt, key)
	if err != nil {
		return nil, nil, err
	}
	k, ok := p.PrivateKey.(*ecdsa.PrivateKey)
	if !ok {
		return nil, nil, errors.New("unexpected key type")
	}
	return p.Leaf, k, nil
}

func writePair(crt, key string, der []byte, k *ecdsa.PrivateKey) error {
	kb, err := x509.MarshalECPrivateKey(k)
	if err != nil {
		return err
	}
	if err := os.WriteFile(key, pem.EncodeToMemory(&pem.Block{Type: "EC PRIVATE KEY", Bytes: kb}), 0o600); err != nil {
		return err
	}
	return os.WriteFile(crt, pem.EncodeToMemory(&pem.Block{Type: "CERTIFICATE", Bytes: der}), 0o644)
}

func serial() *big.Int {
	n, _ := rand.Int(rand.Reader, new(big.Int).Lsh(big.NewInt(1), 120))
	return n
}

// ensureCert คืนใบรับรองที่ตรงกับชื่อเครื่องและ IP ปัจจุบัน ออกใหม่ให้เมื่อ IP เปลี่ยน (เครื่องลูกไม่ต้องติดตั้งซ้ำ)
func ensureCert(dir string) (tls.Certificate, error) {
	f := func(n string) string { return filepath.Join(dir, n) }
	host, now := hostName(), time.Now()
	names := []string{host, "localhost"}
	if host != "localhost" {
		names = append(names, host+".local")
	}
	ca, cak, err := readPair(f("ca.crt"), f("ca.key"))
	if err != nil || !slices.Contains(ca.PermittedDNSDomains, host) || now.After(ca.NotAfter.AddDate(-1, 0, 0)) {
		if cak, err = ecdsa.GenerateKey(elliptic.P256(), rand.Reader); err != nil {
			return tls.Certificate{}, err
		}
		t := &x509.Certificate{SerialNumber: serial(), Subject: pkix.Name{CommonName: "ARH Chemo Dose LAN (" + host + ")"},
			NotBefore: now.Add(-24 * time.Hour), NotAfter: now.AddDate(10, 0, 0), IsCA: true, BasicConstraintsValid: true, MaxPathLenZero: true,
			KeyUsage:                    x509.KeyUsageCertSign,
			PermittedDNSDomainsCritical: true, PermittedDNSDomains: names, PermittedIPRanges: privateNets}
		der, err := x509.CreateCertificate(rand.Reader, t, t, &cak.PublicKey, cak)
		if err != nil {
			return tls.Certificate{}, err
		}
		if err := writePair(f("ca.crt"), f("ca.key"), der, cak); err != nil {
			return tls.Certificate{}, err
		}
		if ca, err = x509.ParseCertificate(der); err != nil {
			return tls.Certificate{}, err
		}
	}
	ips := append(lanIPs(), net.IPv4(127, 0, 0, 1))
	if leaf, _, err := readPair(f("server.crt"), f("server.key")); err == nil && leaf.CheckSignatureFrom(ca) == nil && now.Before(leaf.NotAfter.AddDate(0, -1, 0)) &&
		!slices.ContainsFunc(ips, func(ip net.IP) bool { return leaf.VerifyHostname(ip.String()) != nil }) && leaf.VerifyHostname(host) == nil {
		return tls.LoadX509KeyPair(f("server.crt"), f("server.key"))
	}
	k, err := ecdsa.GenerateKey(elliptic.P256(), rand.Reader)
	if err != nil {
		return tls.Certificate{}, err
	}
	t := &x509.Certificate{SerialNumber: serial(), Subject: pkix.Name{CommonName: host}, NotBefore: now.Add(-24 * time.Hour), NotAfter: now.AddDate(2, 0, 0),
		KeyUsage: x509.KeyUsageDigitalSignature, ExtKeyUsage: []x509.ExtKeyUsage{x509.ExtKeyUsageServerAuth}, BasicConstraintsValid: true, DNSNames: names, IPAddresses: ips}
	der, err := x509.CreateCertificate(rand.Reader, t, ca, &k.PublicKey, cak)
	if err != nil {
		return tls.Certificate{}, err
	}
	if err := writePair(f("server.crt"), f("server.key"), der, k); err != nil {
		return tls.Certificate{}, err
	}
	return tls.LoadX509KeyPair(f("server.crt"), f("server.key"))
}
