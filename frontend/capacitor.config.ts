import type { CapacitorConfig } from "@capacitor/cli";

const config: CapacitorConfig = {
  appId: "com.amaarschool.saas",
  appName: "AmaarSchool",
  webDir: "out",
  server: {
    url: "https://school.amaarapp.online/login",
    cleartext: true,
    errorPath: "offline.html",
    allowNavigation: [
      "school.amaarapp.online",
      "*.school.amaarapp.online",
      "amaarapp.online",
      "*.amaarapp.online",
    ],
  },
};

export default config;
