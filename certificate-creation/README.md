# ComputerClubSystem certificate creation

## Build the image
The image `computerclubsystem/create-certs` is already published to Docker Hub but if you need to build it locally, navigate to the folder where the files `create-ca.mjs`, `create-cert.mjs` and `Dockerfile` are and execute:
```bash
docker buildx build -t computerclubsystem/create-certs .
```

## Prepare local folder for certificate files
Create a folder where the certificate files will be created and provide it as volume ("d:\dev\computerclubsystem\sample-certs" in the samples below)

## Prepare your data
All samples contain placeholders like `BG` (two-letter country code), `YourTown`, `YourCompany`, `CCS3 CA`, `servername` (the name of the computer where Kubernetes cluster is installed), `ca-password` / `operator-connector-password` etc. - replace them with appropriate values

## Create CA (Certificate Authority) certificate
Use the sample below to create CA certificate which will be used later to create client certificates. Provide strong password instead of `ca-password`:
```bash
docker run --rm -it -v "d:\dev\computerclubsystem\sample-certs:/pki" computerclubsystem/create-certs node create-ca.mjs ccs3-ca "/C=BG/ST=YourTown/O=YourCompany/CN=CCS3 CA" ca-password
```
This will create files named `ccs3-ca.crt` and `ccs3-ca.key` in the specified folder. Install the `ccs3-ca.crt` file on all client computers (you will need to log in as administrator or provide administrator credentials). Steps to install (copy the file `ccs3-ca.crt` on a USB drive or share it over the network so client computers can access it):
- Right click on the `ccs3-ca.crt` file
- Select `Install Certificate`
- For "Store Location" select `Local Machine`
- Select `Place all certificates in the following store` and click "Browse"
- Select `Trusted Root Certificate Authorities` and click "OK"
- Click "Next" - "Finish"

## Create certificates for system services
These certificates should be provided to Kubernetes as secrets for the services to use them. You can change `DNS:servername` with the name of the server computer, where the system is running. `ca-password` must be changed with the password of the CA certificate created above. `ccs3-ca` must be changed with the name of the CA file. Provide desired values for `/C=...../ST=...../O=....`:
```bash
docker run --rm -it -v "d:\dev\computerclubsystem\sample-certs:/pki" computerclubsystem/create-certs create-cert.mjs ccs3-operator-connector "/C=BG/ST=YourTown/O=YourCompany/CN=operator-connector" "DNS:servername" server "ca-password" "operator-connector-password" ccs3-ca
```
```bash
docker run --rm -it -v "d:\dev\computerclubsystem\sample-certs:/pki" computerclubsystem/create-certs create-cert.mjs ccs3-pc-connector "/C=BG/ST=YourTown/O=YourCompany/CN=pc-connector" "DNS:servername" server "ca-password" "pc-connector-password" ccs3-ca
```
```bash
docker run --rm -it -v "d:\dev\computerclubsystem\sample-certs:/pki" computerclubsystem/create-certs create-cert.mjs ccs3-qrcode-signin "/C=BG/ST=YourTown/O=YourCompany/CN=qrcode-signin" "DNS:servername" server "ca-password" "qrcode-signin-password" ccs3-ca
```
```bash
docker run --rm -it -v "d:\dev\computerclubsystem\sample-certs:/pki" computerclubsystem/create-certs create-cert.mjs ccs3-static-files-service "/C=BG/ST=YourTown/O=YourCompany/CN=static-files-service" "DNS:servername" server "ca-password" "static-files-service-password" ccs3-ca
```

## Create client certificate for the client computer
Use the sample below to create client certificate used by the client computer to connect to the server. Change `PC20` with the real name of the computer - **this is important - if the name in the certificate's "CN=" or "DNS:" part is not the same as the computer name, the client computer software will not find its certificate and will not start**. Change `PC20-password` with strong password for the certificate for PC20 computer, `ca-password` must be changed with the password of the CA certificate created above. Also change `YourTown` and `YourCompany` with the corresponding values:
```bash
docker run --rm -it -v "d:\dev\computerclubsystem\sample-certs:/pki" computerclubsystem/create-certs create-cert.mjs PC20 "/C=BG/ST=YourTown/O=YourCompany/CN=PC20" "DNS:PC20" client "ca-password" "pc20-password" ccs3-ca
```

Certificate file with name `PC20.pfx` will be created - install it on the PC20 computer in "Local Machine" - "Personal". Steps to install:
- Right click on the `PC20.pfx` file
- Select `Install PFX`
- For "Store Location" select `Local Machine`
- Click "Next" and again "Next" button
- Provide the password you used in `pc20-password` above
- Click "Next"
- Select `Place all certificates in the following store` and click "Browse"
- Select `Personal` - "OK" button - "Next" button
- Click "OK" - "Next" - "Finish"

## Create server certificate for the client computer
Use the sample below to create server certificate used by the client computer to accept connections from the client app. Change `PC20` with the real name of the computer and `PC2-=password` with strong password for the certificate for PC20 computer, `ca-password` must be changed with the password of the CA certificate created above. Also change `YourTown` and `YourCompany` with the corresponding values, do not change `localhost`:
```bash
docker run --rm -it -v "d:\dev\computerclubsystem\sample-certs:/pki" computerclubsystem/create-certs create-cert.mjs PC20.localhost "/C=BG/ST=YourTown/O=YourCompany/CN=localhost" "DNS:localhost" server "ca-password" "pc20-password" ccs3-ca
```

Certificate file with name `PC20.localhost.pfx` will be created - install this on the PC20 computer in "Local Machine" - "Personal" the same way the `PC20.pfx` was installed above.

Repeat `Create client certificate for the client computer` and `Create server certificate for client computer` for all client computers.