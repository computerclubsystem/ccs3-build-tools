import forge from "node-forge";
import fs from "fs";

if (process.argv.length < 9) {
    showUsage();
    process.exit(1);
}

function showUsage() {
    console.log(
        "Usage: node create-cert.mjs " +
        "<cert-name> <common-name> <san-list> <cert-type> " +
        "<ca-key-password> <pfx-password> <ca-name>\n\n" +
        "  <cert-name>        Output file name without extension (e.g., PC1)\n" +
        "  <common-name>      Certificate Common Name (CN) (e.g., \"/C=US/ST=California/O=MyOrg/OU=MyOrgUnit/CN=PC1\")\n" +
        "  <san-list>         Comma-separated SAN entries (e.g., \"DNS:PC1,IP:10.0.0.5\")\n" +
        "  <cert-type>        server | client | both\n" +
        "  <ca-key-password>  Password to decrypt the CA private key\n" +
        "  <pfx-password>     Password to encrypt the generated PFX\n" +
        "  <ca-name>          Name of CA files without extension (e.g., \"my-ca\")\n"
    );
}

function parseDN(dnString) {
    // Remove leading slash if present
    if (dnString.startsWith("/")) {
        dnString = dnString.slice(1);
    }

    const parts = dnString.split("/");
    const attrs = [];

    const map = {
        C: "countryName",
        ST: "stateOrProvinceName",
        L: "localityName",
        O: "organizationName",
        OU: "organizationalUnitName",
        CN: "commonName"
    };

    for (const part of parts) {
        const [key, value] = part.split("=");
        if (!key || !value) continue;

        const forgeName = map[key];
        if (forgeName) {
            attrs.push({ name: forgeName, value });
        }
    }

    return attrs;
}

function assertFileDoesNotExist(path) {
    if (fs.existsSync(path)) {
        console.error(`ERROR: Output file already exists: ${path}`);
        console.error("Refusing to overwrite an existing file.");
        process.exit(1);
    }
}

// Write helper
const write = (path, data) => {
    fs.writeFileSync(path, data);
    console.log("Wrote:", path);
};

// Generate RSA-4096 key pair
const generateKeyPair = () => forge.pki.rsa.generateKeyPair(4096);

// Create certificate with SAN + EKU
const createCertificate = ({ subject, san, eku, issuerCert, issuerKey }) => {
    const cert = forge.pki.createCertificate();
    cert.publicKey = subject.keyPair.publicKey;
    cert.serialNumber = (Math.floor(Math.random() * 1e16)).toString(16);

    cert.validity.notBefore = new Date();
    cert.validity.notAfter = new Date();
    cert.validity.notAfter.setFullYear(cert.validity.notBefore.getFullYear() + 10);

    cert.setSubject(subject.subjectAttrs);
    cert.setIssuer(issuerCert.subject.attributes);

    cert.setExtensions([
        { name: "basicConstraints", cA: false },
        { name: "keyUsage", digitalSignature: true, keyEncipherment: true },
        { name: "extKeyUsage", ...eku },
        {
            name: "subjectAltName",
            altNames: san.map((entry) => {
                if (entry.startsWith("DNS:")) {
                    return { type: 2, value: entry.substring(4) };
                }
                if (entry.startsWith("IP:")) {
                    return { type: 7, ip: entry.substring(3) };
                }
            }),
        },
    ]);

    cert.sign(issuerKey.privateKey, forge.md.sha256.create());
    return cert;
};

// Create PFX
const createPfx = ({ privateKey, certificate, caCert, password }) =>
    forge.pkcs12.toPkcs12Asn1(
        privateKey,
        certificate,
        password,
        { algorithm: "3des", ca: [caCert] }
    );

// MAIN
const [
    , ,
    fileBaseName,
    subjectCN,
    sanListStr,
    usage,
    caPassword,
    pfxPassword,
    caName
] = process.argv;

if (!fileBaseName || !subjectCN || !sanListStr || !usage || !caPassword || !pfxPassword || !caName) {
    showUsage();
    process.exit(1);
}

const keyFilePath = `/pki/${fileBaseName}.key`;
const certFilePath = `/pki/${fileBaseName}.crt`;
const pfxFilePath = `/pki/${fileBaseName}.pfx`;
assertFileDoesNotExist(keyFilePath);
assertFileDoesNotExist(certFilePath);
assertFileDoesNotExist(pfxFilePath);


const sanList = sanListStr.split(",");

// Load CA
const caKeyPath = `/pki/${caName}.key`;
const caCertPath = `/pki/${caName}.crt`;
if (!fs.existsSync(caKeyPath) || !fs.existsSync(caCertPath)) {
    console.error(`ERROR: CA files not found:\n  ${caKeyPath}\n  ${caCertPath}`);
    process.exit(1);
}
const caKeyPem = fs.readFileSync(caKeyPath, "utf8");
const caCertPem = fs.readFileSync(caCertPath, "utf8");

const caKey = forge.pki.decryptRsaPrivateKey(caKeyPem, caPassword);
if (!caKey) {
    console.error("ERROR: Invalid CA password");
    process.exit(1);
}

const caCert = forge.pki.certificateFromPem(caCertPem);

// Generate leaf key
const keyPair = generateKeyPair();

// Subject attributes
let subjectAttrs;
if (subjectCN.startsWith("/")) {
    subjectAttrs = parseDN(subjectCN);
} else {
    // Simple CN mode
    subjectAttrs = [
        { name: "commonName", value: subjectCN }
    ];
}

// EKU
const eku = {
    clientAuth: usage === "client" || usage === "both",
    serverAuth: usage === "server" || usage === "both",
};

// Create certificate
const cert = createCertificate({
    subject: { keyPair, subjectAttrs },
    san: sanList,
    eku,
    issuerCert: caCert,
    issuerKey: { privateKey: caKey },
});

// Convert to PEM
const keyPem = forge.pki.privateKeyToPem(keyPair.privateKey);
const certPem = forge.pki.certificateToPem(cert);

write(`/pki/${fileBaseName}.key`, keyPem);
write(`/pki/${fileBaseName}.crt`, certPem);

// Create PFX
const pfxAsn1 = createPfx({
    privateKey: keyPair.privateKey,
    certificate: cert,
    caCert,
    password: pfxPassword,
});

const pfxDer = forge.asn1.toDer(pfxAsn1).getBytes();
fs.writeFileSync(`/pki/${fileBaseName}.pfx`, Buffer.from(pfxDer, "binary"));
console.log("Wrote:", `/pki/${fileBaseName}.pfx`);
