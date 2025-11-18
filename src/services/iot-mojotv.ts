
import { db } from "./redis";
import { IotDuerOS } from "./iot-dueros";
import { DeviceStatus } from "../types";


//wget -qSO - https://mojotv-api-eu.mojotv.cloud/fast/device/transfer  --header='Content-Type: application/json' --post-data='{"id":"80646fd03010","to":"cn"}'
export async function transferDeviceToCn(id: string): Promise<string> {
    if (!id) return '';
    try {
        const response = await fetch(
            `https://mojotv-api-eu.mojotv.cloud/fast/device/transfer`,
            {
                method: 'POST',
                headers: {
                    'Content-Type': 'application/json',
                },
                body: JSON.stringify({
                    id,
                    to: "cn"
                })
            }
        )
        if (!response.ok) {
            return `Failed to transfer device: ${await response.text()}`;
        }
        const result = await response.json();
        if (!result.isok) {
            return `Failed to transfer device: ${JSON.stringify(result)}`;
        }
        return '';
    } catch (e: any) {
        return `Error occurred while transferring device: ${e.message}`;
    }
}


const broker:any={} // pub/sub of redis

broker.sub("API:Integrations" as any, async (event: any) => {
    //to handle device changes
    console.debug("device changes")
    console.debug(JSON.stringify(event))
    const userIds = (event.ul || []) as number[];
    //sleep 5 second
    //await new Promise(resolve => setTimeout(resolve, 5000));
    for (const userId of userIds) {
        const duerosOpenUid = await db().duerOsOpenUidGet(userId)
        if (duerosOpenUid) {
            IotDuerOS.deviceSync([duerosOpenUid])
        }
    }
    //sleep 10 second
    await new Promise(resolve => setTimeout(resolve, 10 * 1000));
    if (event.data && typeof event.data === "object" && "data" in event.data && event.data.data && typeof event.data.data === "object" && "id" in event.data.data) {
        const deviceId: string = (event.data as any).data.id || '';
        const result = await transferDeviceToCn(deviceId);
        if (result) {
            console.error('transferDeviceToCn', result);
        }
    }
});

broker.sub("mojotv:StatusOnChange" as any, async (event: any) => {
    //to handle device changes
    //console.log("mojotv:StatusOnChangeJSON: ", JSON.stringify(event))
    const userIds = (event.ul || []) as number[];//eg [6]
    if (userIds.length === 0) {
        console.error("No user IDs found");
        return
    }



    const device: { id?: string; code?: string, [key: string]: any } = event.device || {};//eg {"id": "52986909492800","type": "relay",    "code": "S3PL-00112EU",    "mode": "",    "sleeps": false,    "lat": 22.5559,    "lng": 114.0577,    "gen": "G2"  }
    const statusObj: { [key: string]: any } = event.status || {};
    const oldStatus: { [key: string]: any } = event.old_status || {};
    //



    // const diff = deepDiff(oldStatus, statusObj);
    // if (diff) {
    //     console.log('Status diff:', JSON.stringify(diff, null, 2));
    // }

    const light0 = statusObj["light:0"]
    const light1 = statusObj["light:1"]
    const swith0 = statusObj['switch:0']
    const swith1 = statusObj['switch:1']
    const deviceId: string = device.id || '';//eg 52986909492800
    const deviceIdHex: string = parseInt(deviceId, 10).toString(16);
    const cloudConnected = statusObj.cloud?.connected || false;
    const code = device.code || '';//eg S3PL-00112EU
    const metadataArr = Array.isArray(event.metadata) ? event.metadata : [];
    const name: string = metadataArr.length > 0 && typeof metadataArr[0] === 'object'
        ? ((metadataArr[0] as { name?: string }).name ?? "")
        : "";

    let attributesNames = ['name', 'connectivity', 'brightness', 'turnOnState', 'humidity', 'temperature', 'electricityCapacity'];
    if (code == "S3DM-0A101WWL") {
        //light dimmer only has light0
        // console.log("light0 info: ", JSON.stringify(light0));
        attributesNames = ['name', 'connectivity', 'brightness', 'turnOnState'];
        const stats: DeviceStatus = {
            name,
            connectivity: cloudConnected ? "REACHABLE" : "UNREACHABLE",
            turnOnState: light0.output ? "ON" : "OFF",
            brightness: light0.brightness || 0
        }
        await db().mojotvDeviceLatestStatusSet(deviceIdHex, stats)

    } else if (code == "SPEM-003CEBEU") {
        //meter mojotv Pro 3EM without swith 三相电表
        attributesNames = ['name', 'connectivity', 'electricityCapacity'];

        const em10 = statusObj['em1:0']
        const totalPower = em10?.total_act_power || 0 // a b c
        const stats: DeviceStatus = {
            name,
            connectivity: cloudConnected ? "REACHABLE" : "UNREACHABLE",
            electricityCapacity: totalPower
        }
        await db().mojotvDeviceLatestStatusSet(deviceIdHex, stats)

    } else if (code == "S3EM-002CXCEU") {
        //meter mojotv EM Gen3  with switch0(shared) em1data0 em1data1
        attributesNames = ['name', 'connectivity', 'turnOnState', 'electricityCapacity'];
        const em10 = statusObj['em1:0']
        const em11 = statusObj['em1:1']
        const stats: DeviceStatus = {
            name,
            connectivity: cloudConnected ? "REACHABLE" : "UNREACHABLE",
            turnOnState: swith0.output ? "ON" : "OFF",
            electricityCapacity: (em10?.act_power || 0) + (em11?.act_power || 0)
        }
        await db().mojotvDeviceLatestStatusSet(deviceIdHex, stats)
    } else if (code == "S3PL-00112EU") {
        //mojotv Plug S Gen3 不是重点
        attributesNames = ['name', 'connectivity', 'turnOnState'];
        const stats: DeviceStatus = {
            name,
            connectivity: cloudConnected ? "REACHABLE" : "UNREACHABLE",
            turnOnState: swith0.output ? "ON" : "OFF"
        }
        await db().mojotvDeviceLatestStatusSet(deviceIdHex, stats)
    } else if (code == "S3SN-0U12A") {
        attributesNames = ['name', 'connectivity', 'humidity', 'temperature'];
        // mojotv H&T G3 heat and temperature 不是重点
        //console.log("status. ", JSON.stringify(event))
        const temperature0 = statusObj['temperature:0']
        const humidity0 = statusObj['humidity:0']
        const stats: DeviceStatus = {
            name,
            connectivity: cloudConnected ? "REACHABLE" : "UNREACHABLE",
            turnOnState: "ON",
            brightness: 100,
            temperature: temperature0.tC || 0,
            humidity: humidity0.rh || 0
        }
        await db().mojotvDeviceLatestStatusSet(deviceIdHex, stats)
    } else if (code == "S3SW-0A2X4EUL") {
        //mojotv 2L Gen3 double switch0 swith1 
        attributesNames = ['name', 'connectivity', 'brightness', 'turnOnState'];
        const stats0: DeviceStatus = {
            name,
            connectivity: cloudConnected ? "REACHABLE" : "UNREACHABLE",
            turnOnState: swith0.output ? "ON" : "OFF",

        }
        await db().mojotvDeviceLatestStatusSet(deviceIdHex, stats0)
        const stats1: DeviceStatus = {
            name,
            connectivity: cloudConnected ? "REACHABLE" : "UNREACHABLE",
            turnOnState: swith1.output ? "ON" : "OFF"
        }
        await db().mojotvDeviceLatestStatusSet(deviceIdHex + "_1", stats1)
    } else {
        console.error("Unknown device type:", code)
    }
    const openUid: string = await db().duerOsOpenUidGet(userIds[0]) || ''//duerOS open UID
    await Promise.all(
        attributesNames.map(attrName =>
            IotDuerOS.changeReport(openUid, deviceIdHex, attrName)
        )
    );
});

function parseId(hexId: string): { deviceId: number, channel: number } {
    //hexId eg1: 8cbfea96b124_1 eg2: 8cbfea96b124 or decimal number 248242
    let channel = 0;
    let deviceId = 0;
    const [idHex, channelStr] = hexId.split('_', 2);
    if (channel) {
        channel = parseInt(channelStr, 10);
    }
    if (idHex && idHex.length > 0) {
        deviceId = parseInt(idHex, 16);
    }
    return { deviceId, channel };
}



export class Iotmojotv {
    static async controlToggle(userId: number, deviceId: string, device: 'light' | 'switch') {
        //{"event":"mojotv:JrpcRequest","trid":1755055661860,"deviceId":"251458041414384","method":"light.toggle","params":{"id":0}}	        //15:26:42 6 Aug 2025iotn_mojotv-1-cn{"head":",","body":{"event":"mojotv:JrpcResponse","trid":"iotn_mojotv-1-cn^203^1754465202074^USERS","deviceId":"52986909492800","response":{"result":{"was_on":false}}}}	
        //above msg is got throught hk_sock in browser F12 network


        const { deviceId: deviceIdNum, channel } = parseId(deviceId);

        const e: any = {
            event: 'mojotv:JrpcRequest',
            trid: new Date().getTime(),
            deviceId: `${deviceIdNum}`,//must be a decimal number string
            method: `${device}.toggle`,
            user: userId,//user ID must be correct
            params: { id: channel }//double instance has 1 0, single instance only has 0
        }
        broker.req(e as any)
    }
    static async controlTimer(userId: number, deviceId: string, device: 'light' | 'switch', id: 1 | 0 = 0) {
        //{"event":"mojotv:JrpcRequest","trid":1755055661860,"deviceId":"251458041414384","method":"light.toggle","params":{"id":0}}	        //15:26:42 6 Aug 2025iotn_mojotv-1-cn{"head":",","body":{"event":"mojotv:JrpcResponse","trid":"iotn_mojotv-1-cn^203^1754465202074^USERS","deviceId":"52986909492800","response":{"result":{"was_on":false}}}}	
        //above msg is got throught hk_sock in browser F12 network
        const auto_on: boolean = false;
        const auto_on_delay: number = 60;
        const auto_off: boolean = false;
        const auto_off_delay: number = 60;

        const e = {
            event: 'mojotv:JrpcRequest',
            trid: new Date().getTime(),
            deviceId: deviceId,
            method: `${device}.SetConfig`,
            user: userId,//user ID must be correct
            params: {
                id,
                auto_on,
                auto_on_delay,
                auto_off,
                auto_off_delay,
            }//double instance has 1 0, single instance only has 0
        }
        broker.req(e as any)

    }

    static async controlBrightness(userId: number, deviceId: string, brightness: number) {

        const { deviceId: deviceIdNum, channel } = parseId(deviceId);

        if (brightness > 100) {
            brightness = 100;
        }
        if (brightness < 0) {
            brightness = 0;
        }

        //{"event":"mojotv:JrpcRequest","trid":1755055880308,"deviceId":"251458041414384","method":"light.set","params":{"id":0,"brightness":64}}	
        const e = {
            event: 'mojotv:JrpcRequest',
            trid: new Date().getTime(),
            deviceId: `${deviceIdNum}`,//must be a decimal number string
            method: `light.set`,
            user: userId,//user ID must be correct
            params: { id: channel, brightness }
        }
        broker.req(e as any)
    }

}


