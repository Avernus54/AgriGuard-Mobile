# Raspberry Pi Wi-Fi provisioning

These files let the AgriGuard app give a Raspberry Pi Wi-Fi details while the
phone is connected to the `AgriGuard-Setup` hotspot. They target Raspberry Pi
OS Bookworm, which uses NetworkManager and `nmcli`.

## First-time setup

On the Pi, copy this folder and install the service:

```bash
sudo install -d -m 755 /opt/agriguard /etc/agriguard
sudo install -m 755 provision_server.py /opt/agriguard/provision_server.py
sudo install -m 755 setup-hotspot.sh /opt/agriguard/setup-hotspot.sh
sudo install -m 644 agriguard-provision.service /etc/systemd/system/agriguard-provision.service
TOKEN=$(openssl rand -hex 32)
sudo sh -c "printf 'AGRIGUARD_SETUP_TOKEN=%s\n' '$TOKEN' > /etc/agriguard/provision.env"
sudo chmod 600 /etc/agriguard/provision.env
sudo systemctl daemon-reload
sudo systemctl enable --now agriguard-provision.service
```

The provisioning service intentionally runs as the system service user so it
can ask NetworkManager to create and switch Wi-Fi connections. Do not add a
hard-coded `User=pi` line: newer Raspberry Pi OS installations often use a
different account name.

Copy the same token into the mobile project's `.env` file:

```dotenv
EXPO_PUBLIC_PI_SETUP_URL=http://10.42.0.1:5000
EXPO_PUBLIC_PI_SETUP_TOKEN=the-token-printed-above
```

Create the setup hotspot (replace the password with an 8–63 character value):

```bash
sudo /opt/agriguard/setup-hotspot.sh "choose-a-strong-hotspot-password"
```

On the phone, join `AgriGuard-Setup`, open **Overview → Configure Raspberry Pi
Wi-Fi**, enter the target Wi-Fi network, and tap **Connect Raspberry Pi**. The
phone should receive confirmation before the Pi leaves the hotspot; it will
then join the selected Wi-Fi network. Open the router's connected-device list
or use the Pi locally to find its new IP address.

## Verify and troubleshoot

```bash
sudo systemctl status agriguard-provision.service
journalctl -u agriguard-provision.service -f
nmcli device status
```

The service deliberately never logs Wi-Fi passwords. If the Pi cannot join a
network, the service log reports NetworkManager's reason without exposing the
credential.

## LoRa status reporting

`main.py` reports the LoRa receiver's status to Supabase every minute while it
is running. Configure these environment variables for the process that starts
the program:

```dotenv
SUPABASE_URL=https://your-project.supabase.co
SUPABASE_KEY=your-server-only-service-role-key
```

Keep the service-role key on the Pi only; never add it to the mobile app's
`.env` file. Restart the Pi program after updating it. The Overview screen
will show the LoRa module as active after the next heartbeat (within one
minute).
