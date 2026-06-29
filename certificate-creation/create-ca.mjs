import forge from "node-forge";
import fs from "fs";

if (process.argv.length !== 5) {
    showUsage();
    process.exit(1);
}

function showUsage() {
    console.log(
        "Usage: node create-ca.mjs <file-base-name> <ca-name-or-dn> <password>\n\n" +
        "  <file-base-name>    The name of the output file without extension\n" +
        "  <ca-name-or-dn>     Either a simple CA name (e.g., \"My CA\")\n" +
        "                      or a full DN string (e.g., \"/C=US/O=MyOrg/OU=MyOrgUnit/CN=My CA\")\n" +
        "  <ca-key-password>   Password used to encrypt the CA private key\n"
    );
}

function assertFileDoesNotExist(path) {
    if (fs.existsSync(path)) {
        console.error(`ERROR: Output file already exists: ${path}`);
        console.error("Refusing to overwrite an existing CA file.");
        process.exit(1);
    }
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

const write = (path, data) => {
    fs.writeFileSync(path, data);
    console.log("Wrote:", path);
};

const [
    , ,
    fileBaseName,
    caNameOrDn,
    password
] = process.argv;

if (!fileBaseName || !caNameOrDn || !password) {
    showUsage();
    process.exit(1);
}

const keyPath = `/pki/${fileBaseName}.key`;
const crtPath = `/pki/${fileBaseName}.crt`;
assertFileDoesNotExist(keyPath);
assertFileDoesNotExist(crtPath);

// Generate RSA-4096 key pair
console.log("Generating RSA-4096 CA key...");
const keyPair = forge.pki.rsa.generateKeyPair(4096);

// Create self-signed CA certificate
const cert = forge.pki.createCertificate();
cert.publicKey = keyPair.publicKey;
cert.serialNumber = (Math.floor(Math.random() * 1e16)).toString(16);

cert.validity.notBefore = new Date();
cert.validity.notAfter = new Date();
cert.validity.notAfter.setFullYear(cert.validity.notBefore.getFullYear() + 10);

let subjectAttrs;
if (caNameOrDn.startsWith("/")) {
    subjectAttrs = parseDN(caNameOrDn);
} else {
    subjectAttrs = [
        { name: "commonName", value: caNameOrDn }
    ];
}

cert.setSubject(subjectAttrs);
cert.setIssuer(subjectAttrs);

cert.setExtensions([
    { name: "basicConstraints", cA: true },
    { name: "keyUsage", keyCertSign: true, cRLSign: true },
    { name: "subjectKeyIdentifier" }
]);

cert.sign(keyPair.privateKey, forge.md.sha256.create());

// Encrypt private key
const encryptedKeyPem = forge.pki.encryptRsaPrivateKey(
    keyPair.privateKey,
    password,
    { algorithm: "aes256" }
);

// Convert cert to PEM
const certPem = forge.pki.certificateToPem(cert);

// Write files
write(keyPath, encryptedKeyPem);
write(crtPath, certPem);

console.log("CA generation complete.");
