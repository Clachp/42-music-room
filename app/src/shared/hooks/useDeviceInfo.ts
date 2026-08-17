import { Device } from '@capacitor/device';
import { useEffect, useState } from 'react';

export type DeviceInfo = {
  model: string;
  platform: string;
  operatingSystem: string;
  osVersion: string;
};

export function useDeviceInfo(): DeviceInfo | null {
  const [deviceInfo, setDeviceInfo] = useState<DeviceInfo | null>(null);

  useEffect(() => {
    void Device.getInfo().then((info) => {
      setDeviceInfo({
        platform: info.platform,
        model: info.model,
        operatingSystem: info.operatingSystem,
        osVersion: info.osVersion
      });
    });
  }, []);

  return deviceInfo;
}
