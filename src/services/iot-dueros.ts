import { DeviceInfo } from "../types"
import { db } from "./redis"
import { config, CONST_VARS } from "../types/const"
import { randomUUID } from 'node:crypto'
import { Iotmojotv } from "./iot-mojotv"


interface DuerOsAppliance {
    applianceTypes: string[]
    applianceId: string//设备标识符。标识符在用户拥有的所有设备上必须是唯一的。此外，标识符需要在同一设备的多个发现请求之间保持一致，如发生变化，会被认为新设备。标识符可以包含任何字母或数字和以下特殊字符：_ - = # ; : ? @ &。标识符不能超过256个字符。	
    modelName: string//设备型号名称，是字符串类型，长度不能超过128个字符。	
    version: string//供应商提供的设备版本。是字符串类型，长度不能超过128个字符。	
    friendlyName: string//用户用来识别设备的名称。 是字符串类型，不能包含特殊字符和标点符号，长度不能超过128个字符。	
    friendlyDescription: string//设备相关的描述，描述内容提需要提及设备厂商，使用场景及连接方式，长度不超过128个字符。	
    isReachable: boolean//设备当前是否能够到达。true表示设备当前可以到达，false表示当前设备不能到达。
    actions: string[]//设备支持的操作列表。更详细见 https://dueros.baidu.com/didp/doc/dueros-bot-platform/dbp-smart-home/protocol/discovery-message_markdown#设备操作类型
    additionalApplianceDetails: any//提供给设备云使用，存放设备或场景相关的附加信息，是键值对。DuerOS不解析或使用这些数据。该属性的内容不能超过5000字节。
    manufacturerName: string//设备制造商的名称。是字符串类型，长度不能超过128个字符。
    attributes?: Array<{
        name: string
        value: string | number
        scale?: string
        timestampOfSample?: number
        uncertaintyInMilliseconds?: number
        legalValue?: string
    }>
}



export class IotDuerOS {
    static async handleDiscoverAppliances(payload: any): Promise<any> {
        const accessToken = payload.accessToken || ''
        const duerosOpenUid = payload.openUid || ''
        const uKey = await db().oAuthAccessTokenUkey(accessToken)
        if (!uKey) {
            throw new Error('Invalid access token')
        }
        const userId = uKey.id
        //save userId dueros open ID relation
        await db().duerOsOpenUidSet(userId, duerosOpenUid)

        let devices: DeviceInfo[] = await db().userDevices(userId) || []
        if (devices.length == 0) {
            console.error('No devices found for user:', userId)
        }
        devices = devices.filter((d: DeviceInfo) => {
            return !(d.type === 'S3EM-002CXCEU' && d.id.includes("_"))
        })
        let appliances: DuerOsAppliance[] = []
        for (const deviceInfo of devices) {
            if (!deviceInfo.id || !deviceInfo.type) {
                continue
            }
            const deviceState = await db().mojotvDeviceLatestStatusGet(deviceInfo.id);

            const appliance: DuerOsAppliance = {
                applianceTypes: [],
                applianceId: deviceInfo.id,
                modelName: deviceInfo.type,
                version: '1.0.0',
                friendlyName: deviceInfo.name,
                friendlyDescription: '',
                isReachable: deviceInfo.cloud_online,
                actions: [],
                additionalApplianceDetails: deviceInfo,
                manufacturerName: CONST_VARS.manufacturerName
            };

            if (deviceInfo.type === 'S3PL-00112EU') {
                appliance.applianceTypes = ['SOCKET'];
                appliance.actions = ['turnOn', 'turnOff'];
                appliance.friendlyDescription = 'Plug S Gen3（欧版） 智能插座';
                if (deviceState) {
                    appliance.attributes = [
                        {
                            "name": "turnOnState",
                            "value": deviceState.turnOnState || "OFF",
                            "scale": "",
                            "timestampOfSample": Date.now(),
                            "uncertaintyInMilliseconds": 1000,
                            "legalValue": "(ON, OFF)"
                        },
                        {
                            "name": "connectivity",
                            "value": deviceState.connectivity,
                            "scale": "",
                            "timestampOfSample": Date.now(),
                            "uncertaintyInMilliseconds": 1000,
                            "legalValue": "(UNREACHABLE, REACHABLE)"
                        },
                        {
                            "name": "name",
                            "value": deviceState.name || "UNKNOWN_DEVICE_NAME",
                            "timestampOfSample": Date.now(),
                            "uncertaintyInMilliseconds": 1000,
                        }
                    ]
                }

            } else if (deviceInfo.type === 'S3SW-0A2X4EUL') {
                //mojotv 2L Gen3 double instance
                appliance.applianceTypes = ['SOCKET'];
                appliance.actions = ['turnOn', 'turnOff',];
                appliance.friendlyDescription = 'S3SW-0A2X4EUL 双通道智能开关模块';

                if (deviceState) {
                    appliance.attributes = [
                        {
                            "name": "turnOnState",
                            "value": deviceState.turnOnState || "OFF",
                            "scale": "",
                            "timestampOfSample": Date.now(),
                            "uncertaintyInMilliseconds": 1000,
                            "legalValue": "(ON, OFF)"
                        },
                        {
                            "name": "connectivity",
                            "value": deviceState.connectivity,
                            "scale": "",
                            "timestampOfSample": Date.now(),
                            "uncertaintyInMilliseconds": 1000,
                            "legalValue": "(UNREACHABLE, REACHABLE)"
                        },
                        {
                            "name": "name",
                            "value": deviceState.name || "UNKNOWN_DEVICE_NAME",
                            "timestampOfSample": Date.now(),
                            "uncertaintyInMilliseconds": 1000,
                        },
                    ]
                }


            } else if (deviceInfo.type === 'S3EM-002CXCEU') {
                //mojotv EM Gen3  double instance
                appliance.applianceTypes = ['SOCKET'];
                appliance.actions = ['turnOn', 'turnOff', 'getElectricityCapacity'];
                appliance.friendlyDescription = 'S3EM-002CXCEU 智能能耗监测设备';

                if (deviceState) {
                    appliance.attributes = [
                        {
                            "name": "turnOnState",
                            "value": deviceState.turnOnState || "OFF",
                            "scale": "",
                            "timestampOfSample": Date.now(),
                            "uncertaintyInMilliseconds": 1000,
                            "legalValue": "(ON, OFF)"
                        },
                        {
                            "name": "connectivity",
                            "value": deviceState.connectivity,
                            "scale": "",
                            "timestampOfSample": Date.now(),
                            "uncertaintyInMilliseconds": 1000,
                            "legalValue": "(UNREACHABLE, REACHABLE)"
                        },
                        {
                            "name": "name",
                            "value": deviceState.name || "UNKNOWN_DEVICE_NAME",
                            "timestampOfSample": Date.now(),
                            "uncertaintyInMilliseconds": 1000,
                        }, {
                            "name": "electricityCapacity",
                            "value": `${deviceState?.electricityCapacity || 0}`,
                            "scale": "W",
                            "timestampOfSample": Date.now(),
                            "uncertaintyInMilliseconds": 0
                        }

                    ]
                }

            } else if (deviceInfo.type === 'S3DM-0A101WWL') {
                //mojotv Dimmer Gen3
                appliance.applianceTypes = ['LIGHT'];
                appliance.actions = ['turnOn', 'turnOff', 'setBrightnessPercentage'];
                appliance.friendlyDescription = 'S3DM-0A101WWL 单通道智能调光器';
                if (deviceState) {
                    appliance.attributes = [
                        {
                            "name": "turnOnState",
                            "value": deviceState.turnOnState || "OFF",
                            "scale": "",
                            "timestampOfSample": Date.now(),
                            "uncertaintyInMilliseconds": 1000,
                            "legalValue": "(ON, OFF)"
                        },
                        {
                            "name": "connectivity",
                            "value": deviceState.connectivity,
                            "scale": "",
                            "timestampOfSample": Date.now(),
                            "uncertaintyInMilliseconds": 1000,
                            "legalValue": "(UNREACHABLE, REACHABLE)"
                        },
                        {
                            "name": "name",
                            "value": deviceState.name || "UNKNOWN_DEVICE_NAME",
                            "timestampOfSample": Date.now(),
                            "uncertaintyInMilliseconds": 1000,
                        },
                        {
                            "name": "brightness",
                            "value": deviceState.brightness || 0,
                            "scale": "%",
                            "timestampOfSample": Date.now(),
                            "uncertaintyInMilliseconds": 1000,
                            "legalValue": "[0, 100]"
                        }
                    ]
                }

            } else if (deviceInfo.type === 'SPEM-003CEBEU') {
                //mojotv Pro 3EM
                appliance.applianceTypes = ['ROBOT'];
                appliance.actions = ['getElectricityCapacity'];
                appliance.friendlyDescription = 'SPEM-003CEBEU 三相能耗监测设备';
                if (deviceState) {
                    appliance.attributes = [
                        {
                            "name": "connectivity",
                            "value": deviceState.connectivity,
                            "scale": "",
                            "timestampOfSample": Date.now(),
                            "uncertaintyInMilliseconds": 1000,
                            "legalValue": "(UNREACHABLE, REACHABLE)"
                        },
                        {
                            "name": "name",
                            "value": deviceState.name || "UNKNOWN_DEVICE_NAME",
                            "timestampOfSample": Date.now(),
                            "uncertaintyInMilliseconds": 1000,
                        }, {
                            "name": "electricityCapacity",
                            "value": `${deviceState?.electricityCapacity || 0}`,
                            "scale": "W",
                            "timestampOfSample": Date.now(),
                            "uncertaintyInMilliseconds": 0
                        }
                    ]
                }

            } else if (deviceInfo.type === 'S3SN-0U12A') {
                //mojotv H&T G3
                appliance.applianceTypes = ['HUMIDIFIER'];
                appliance.actions = ['getTemperature', 'getHumidity'];
                appliance.friendlyDescription = 'S3SN-0U12A Wi-Fi 温湿度传感器';
                if (deviceState) {
                    appliance.attributes = [

                        {
                            "name": "connectivity",
                            "value": deviceState.connectivity,
                            "scale": "",
                            "timestampOfSample": Date.now(),
                            "uncertaintyInMilliseconds": 1000,
                            "legalValue": "(UNREACHABLE, REACHABLE)"
                        },
                        {
                            "name": "name",
                            "value": deviceState.name || "UNKNOWN_DEVICE_NAME",
                            "timestampOfSample": Date.now(),
                            "uncertaintyInMilliseconds": 1000,
                        },
                        {
                            "name": "temperature",
                            "value": deviceState.temperature || 0,
                            "scale": "CELSIUS",
                            "timestampOfSample": Date.now(),
                            "uncertaintyInMilliseconds": 1000,
                            "legalValue": "[-60, 100]"
                        },
                        {
                            "name": "humidity",
                            "value": deviceState.humidity || 0,
                            "scale": "%",
                            "timestampOfSample": Date.now(),
                            "uncertaintyInMilliseconds": 1000,
                            "legalValue": "[0.0, 100.0]"
                        }
                    ]
                }

            } else if (deviceInfo.type === 'S3SW-001X8EU') {
                //JD merchant
                appliance.applianceTypes = ['SOCKET'];
                appliance.actions = ['turnOn', 'turnOff',];
                appliance.friendlyDescription = 'mojotv1MiniG3迷你3代智能开关';

                if (deviceState) {
                    appliance.attributes = [
                        {
                            "name": "turnOnState",
                            "value": deviceState.turnOnState || "OFF",
                            "scale": "",
                            "timestampOfSample": Date.now(),
                            "uncertaintyInMilliseconds": 1000,
                            "legalValue": "(ON, OFF)"
                        },
                        {
                            "name": "connectivity",
                            "value": deviceState.connectivity,
                            "scale": "",
                            "timestampOfSample": Date.now(),
                            "uncertaintyInMilliseconds": 1000,
                            "legalValue": "(UNREACHABLE, REACHABLE)"
                        },
                        {
                            "name": "name",
                            "value": deviceState.name || "UNKNOWN_DEVICE_NAME",
                            "timestampOfSample": Date.now(),
                            "uncertaintyInMilliseconds": 1000,
                        },
                    ]
                }
            } else if (deviceInfo.type === 'S4SW-001P16EU') {
                //JD merchant
                appliance.applianceTypes = ['SOCKET'];
                appliance.actions = ['turnOn', 'turnOff',];
                appliance.friendlyDescription = 'mojotv1PMG4第4代智能开关带功率测量';

                if (deviceState) {
                    appliance.attributes = [
                        {
                            "name": "turnOnState",
                            "value": deviceState.turnOnState || "OFF",
                            "scale": "",
                            "timestampOfSample": Date.now(),
                            "uncertaintyInMilliseconds": 1000,
                            "legalValue": "(ON, OFF)"
                        },
                        {
                            "name": "connectivity",
                            "value": deviceState.connectivity,
                            "scale": "",
                            "timestampOfSample": Date.now(),
                            "uncertaintyInMilliseconds": 1000,
                            "legalValue": "(UNREACHABLE, REACHABLE)"
                        },
                        {
                            "name": "name",
                            "value": deviceState.name || "UNKNOWN_DEVICE_NAME",
                            "timestampOfSample": Date.now(),
                            "uncertaintyInMilliseconds": 1000,
                        },
                    ]
                }
            } else if (deviceInfo.type === 'S4SW-001X16EU') {
                //JD merchant
                appliance.applianceTypes = ['SOCKET'];
                appliance.actions = ['turnOn', 'turnOff',];
                appliance.friendlyDescription = 'mojotv1G4第4代智能开关';

                if (deviceState) {
                    appliance.attributes = [
                        {
                            "name": "turnOnState",
                            "value": deviceState.turnOnState || "OFF",
                            "scale": "",
                            "timestampOfSample": Date.now(),
                            "uncertaintyInMilliseconds": 1000,
                            "legalValue": "(ON, OFF)"
                        },
                        {
                            "name": "connectivity",
                            "value": deviceState.connectivity,
                            "scale": "",
                            "timestampOfSample": Date.now(),
                            "uncertaintyInMilliseconds": 1000,
                            "legalValue": "(UNREACHABLE, REACHABLE)"
                        },
                        {
                            "name": "name",
                            "value": deviceState.name || "UNKNOWN_DEVICE_NAME",
                            "timestampOfSample": Date.now(),
                            "uncertaintyInMilliseconds": 1000,
                        },
                    ]
                }
            } else if (deviceInfo.type === 'S4SW-001P8EU') {
                //JD merchant
                appliance.applianceTypes = ['SOCKET'];
                appliance.actions = ['turnOn', 'turnOff',];
                appliance.friendlyDescription = 'mojotv1PMMiniG4第4代智能开关带功率测量';

                if (deviceState) {
                    appliance.attributes = [
                        {
                            "name": "turnOnState",
                            "value": deviceState.turnOnState || "OFF",
                            "scale": "",
                            "timestampOfSample": Date.now(),
                            "uncertaintyInMilliseconds": 1000,
                            "legalValue": "(ON, OFF)"
                        },
                        {
                            "name": "connectivity",
                            "value": deviceState.connectivity,
                            "scale": "",
                            "timestampOfSample": Date.now(),
                            "uncertaintyInMilliseconds": 1000,
                            "legalValue": "(UNREACHABLE, REACHABLE)"
                        },
                        {
                            "name": "name",
                            "value": deviceState.name || "UNKNOWN_DEVICE_NAME",
                            "timestampOfSample": Date.now(),
                            "uncertaintyInMilliseconds": 1000,
                        },
                    ]
                }
            } else if (deviceInfo.type === 'S4SW-001X8EU') {
                //JD merchant
                appliance.applianceTypes = ['SOCKET'];
                appliance.actions = ['turnOn', 'turnOff',];
                appliance.friendlyDescription = 'mojotv1MiniG4迷你第4代智能开关';

                if (deviceState) {
                    appliance.attributes = [
                        {
                            "name": "turnOnState",
                            "value": deviceState.turnOnState || "OFF",
                            "scale": "",
                            "timestampOfSample": Date.now(),
                            "uncertaintyInMilliseconds": 1000,
                            "legalValue": "(ON, OFF)"
                        },
                        {
                            "name": "connectivity",
                            "value": deviceState.connectivity,
                            "scale": "",
                            "timestampOfSample": Date.now(),
                            "uncertaintyInMilliseconds": 1000,
                            "legalValue": "(UNREACHABLE, REACHABLE)"
                        },
                        {
                            "name": "name",
                            "value": deviceState.name || "UNKNOWN_DEVICE_NAME",
                            "timestampOfSample": Date.now(),
                            "uncertaintyInMilliseconds": 1000,
                        },
                    ]
                }
            } else if (deviceInfo.type === 'S3SW-001P8EU') {
                //JD merchant
                appliance.applianceTypes = ['SOCKET'];
                appliance.actions = ['turnOn', 'turnOff',];
                appliance.friendlyDescription = 'mojotv1PMMiniG3迷你3代智能开关带功率测量';

                if (deviceState) {
                    appliance.attributes = [
                        {
                            "name": "turnOnState",
                            "value": deviceState.turnOnState || "OFF",
                            "scale": "",
                            "timestampOfSample": Date.now(),
                            "uncertaintyInMilliseconds": 1000,
                            "legalValue": "(ON, OFF)"
                        },
                        {
                            "name": "connectivity",
                            "value": deviceState.connectivity,
                            "scale": "",
                            "timestampOfSample": Date.now(),
                            "uncertaintyInMilliseconds": 1000,
                            "legalValue": "(UNREACHABLE, REACHABLE)"
                        },
                        {
                            "name": "name",
                            "value": deviceState.name || "UNKNOWN_DEVICE_NAME",
                            "timestampOfSample": Date.now(),
                            "uncertaintyInMilliseconds": 1000,
                        },
                    ]
                }
            } else if (deviceInfo.type === 'S4SW-002P16EU') {
                //JD merchant
                appliance.applianceTypes = ['SOCKET'];
                appliance.actions = ['turnOn', 'turnOff',];
                appliance.friendlyDescription = 'mojotv2PMG4第4代智能双通道开关带功率计量';

                if (deviceState) {
                    appliance.attributes = [
                        {
                            "name": "turnOnState",
                            "value": deviceState.turnOnState || "OFF",
                            "scale": "",
                            "timestampOfSample": Date.now(),
                            "uncertaintyInMilliseconds": 1000,
                            "legalValue": "(ON, OFF)"
                        },
                        {
                            "name": "connectivity",
                            "value": deviceState.connectivity,
                            "scale": "",
                            "timestampOfSample": Date.now(),
                            "uncertaintyInMilliseconds": 1000,
                            "legalValue": "(UNREACHABLE, REACHABLE)"
                        },
                        {
                            "name": "name",
                            "value": deviceState.name || "UNKNOWN_DEVICE_NAME",
                            "timestampOfSample": Date.now(),
                            "uncertaintyInMilliseconds": 1000,
                        },
                    ]
                }
            } else {
                console.error("product not fullly support yet: ", deviceInfo.type, deviceInfo.id)
            }
            appliances.push(appliance)
        }

        return {
            header: {
                namespace: 'DuerOS.ConnectedHome.Discovery',
                name: 'DiscoverAppliancesResponse',
                messageId: randomUUID(),
                payloadVersion: '1'
            },
            payload: {
                discoveredAppliances: appliances,
                discoveredGroups: []
            }
        }
    }

    static async handleSwitchToggle(payload: any, toState: "ON" | "OFF"): Promise<any> {
        // Implement logic to turn on appliance
        // console.log('Handling Turn On:', JSON.stringify(payload))
        const accessToken = payload.accessToken || ''
        const uKey = await db().oAuthAccessTokenUkey(accessToken)
        if (!uKey) {
            throw new Error('Invalid access token')
        }
        const userId: number = parseInt(uKey.id, 10)
        const applianceId = payload.appliance.applianceId

        const statusNow = await db().mojotvDeviceLatestStatusGet(applianceId)
        if (!statusNow || statusNow.connectivity === "UNREACHABLE") {
            return
        }
        if (statusNow && statusNow.turnOnState !== toState) {
            if (payload.appliance && payload.appliance.additionalApplianceDetails && payload.appliance.additionalApplianceDetails.category === 'light') {
                Iotmojotv.controlToggle(userId, applianceId, 'light')
            } else {
                Iotmojotv.controlToggle(userId, applianceId, 'switch')
            }
        }

        // Example response
        const response: any = {
            header: {
                namespace: 'DuerOS.ConnectedHome.Control',
                name: 'TurnOnConfirmation',
                messageId: randomUUID(),
                payloadVersion: '1'
            },
            payload: {}
        }
        if (toState == "ON") {
            response.header.name = 'TurnOnConfirmation';
        } else {
            response.header.name = 'TurnOffConfirmation';
        }
        //wait 0.6 second
        await new Promise(resolve => setTimeout(resolve, 600));
        const currentStatus = await db().mojotvDeviceLatestStatusGet(applianceId)
        if (currentStatus) {
            response.payload.attributes = [
                {
                    name: 'turnOnState',
                    value: currentStatus.turnOnState,
                    scale: '',
                    timestampOfSample: Date.now(),
                    uncertaintyInMilliseconds: 1000,
                    legalValue: '(ON, OFF)'
                },
                {
                    "name": "brightness",
                    "value": currentStatus.brightness || 0,
                    "scale": "%",
                    "timestampOfSample": Date.now(),
                    "uncertaintyInMilliseconds": 1000,
                    "legalValue": "[0, 100]"
                },

            ]
        } else {
            response.payload.attributes = [
                {
                    name: 'turnOnState',
                    value: 'OFF',
                    scale: '',
                    timestampOfSample: Date.now(),
                    uncertaintyInMilliseconds: 1000,
                    legalValue: '(ON, OFF)'
                },
            ]
        }
        return response
    }
    static async handleElectricityCapacityRequest(payload: any) {
        const applianceId = payload.appliance?.applianceId || ''
        const latestState = await db().mojotvDeviceLatestStatusGet(applianceId)
        const response = {
            "header": {
                "namespace": "DuerOS.ConnectedHome.Query",
                "name": "GetElectricityCapacityResponse",
                "messageId": randomUUID(),
                "payloadVersion": "1"
            },
            "payload": {
                "attributes": [
                    {
                        "name": "electricityCapacity",
                        "value": `${latestState?.electricityCapacity || 0}`,
                        "scale": "W",
                        "timestampOfSample": Date.now(),
                        "uncertaintyInMilliseconds": 0
                    }
                ]
            }
        }
        return response
    }

    static async handleBrightnessPercentage(payload: any) {
        const accessToken = payload.accessToken || ''
        const uKey = await db().oAuthAccessTokenUkey(accessToken)
        if (!uKey) {
            throw new Error('Invalid access token')
        }
        const userId: number = parseInt(uKey.id, 10)
        const applianceId = payload.appliance.applianceId
        const brightness: number = payload.brightness?.value || 0;


        Iotmojotv.controlBrightness(userId, applianceId, brightness)
        //wait 0.6 second
        await new Promise(resolve => setTimeout(resolve, 600));
        const result = await db().mojotvDeviceLatestStatusGet(applianceId)
        const response = {
            "header": {
                "namespace": "DuerOS.ConnectedHome.Control",
                "name": "SetBrightnessPercentageConfirmation",
                "messageId": randomUUID(),
                "payloadVersion": "1"
            },
            "payload": {
                "attributes": [
                    {
                        "name": "brightness",
                        "value": result?.brightness || 100,
                        "scale": "%",
                        "timestampOfSample": Date.now(),
                        "uncertaintyInMilliseconds": 1000,
                        "legalValue": "[0, 100]"
                    }
                ]
            }
        }
        return response
    }
    static async handleSetColorRequest(payload: any) {
        const applianceId = payload.appliance?.applianceId || ''
        const accessToken = payload.accessToken || ''
        const { hue, saturation, brightness } = payload.color || { hue: 0, saturation: 0, brightness: 100 }
        //todo:: not fully supported
        const result: any = {
            "header": {
                "namespace": "DuerOS.ConnectedHome.Control",
                "name": "IncrementColorTemperatureConfirmation",
                "messageId": randomUUID(),
                "payloadVersion": "1"
            },
            "payload": {
                "attributes": [
                    {
                        "name": "colorTemperatureInKelvin",
                        "value": 3000,
                        "scale": "K",
                        "timestampOfSample": 1496741861,
                        "uncertaintyInMilliseconds": 10,
                        "legalValue": "[1000, 10000]"
                    }
                ]
            }
        }
        return result
    }
    static async handleReportStateRequest(payload: any) {
        const applianceId = payload.appliance?.applianceId || ''
        const attributeName = payload.appliance?.attributeName || '';
        const latestState = await db().mojotvDeviceLatestStatusGet(applianceId)
        const deviceCode = payload.appliance?.additionalApplianceDetails?.type || '';
        //console.debug('device code:', deviceCode, applianceId)
        const result: any = {
            "header": {
                "namespace": "DuerOS.ConnectedHome.Query",
                "name": "ReportStateResponse",
                "messageId": randomUUID(),
                "payloadVersion": "1"
            },
            "payload": {
                "attributes": []
            }
        }
        if (deviceCode === 'S3DM-0A101WWL') {
            //dimmer light
            //console.log('dimmer: ',latestState)
            result.payload.attributes = [{
                "name": "connectivity",
                "value": latestState?.connectivity || 'UNREACHABLE',
                "scale": "",
                "timestampOfSample": Date.now(),
                "uncertaintyInMilliseconds": 10,
                "legalValue": "(UNREACHABLE, REACHABLE)"
            }, {
                "name": "name",
                "value": latestState?.name || '',
                "scale": "",
                "timestampOfSample": Date.now(),
                "uncertaintyInMilliseconds": 10
            },
            {
                "name": "brightness",
                "value": latestState?.brightness || 0,
                "scale": "%",
                "timestampOfSample": Date.now(),
                "uncertaintyInMilliseconds": 10,
                "legalValue": "[0, 100]"
            },
            {
                "name": "turnOnState",
                "value": latestState?.turnOnState || 'OFF',
                "scale": "",
                "timestampOfSample": Date.now(),
                "uncertaintyInMilliseconds": 10
            }]
        } else if (deviceCode === 'S3SN-0U12A') {
            //heat and humidity device
            result.payload.attributes = [{
                "name": "connectivity",
                "value": latestState?.connectivity || 'UNREACHABLE',
                "scale": "",
                "timestampOfSample": Date.now(),
                "uncertaintyInMilliseconds": 10,
                "legalValue": "(UNREACHABLE, REACHABLE)"
            },
            {
                "name": "name",
                "value": latestState?.name || '',
                "scale": "",
                "timestampOfSample": Date.now(),
                "uncertaintyInMilliseconds": 10
            },
            {
                "name": "humidity",
                "value": latestState?.humidity || 0,
                "scale": "%",
                "timestampOfSample": Date.now(),
                "uncertaintyInMilliseconds": 10,
                "legalValue": "[0, 100]"
            },
            {
                "name": "temperature",
                "value": latestState?.temperature || 0,
                "scale": "C",
                "timestampOfSample": Date.now(),
                "uncertaintyInMilliseconds": 10,
                "legalValue": "[0, 100]"
            }]
        } else if (deviceCode === 'S3SW-0A2X4EUL') {
            //double channel swith 
            result.payload.attributes = [{
                "name": "connectivity",
                "value": latestState?.connectivity || 'UNREACHABLE',
                "scale": "",
                "timestampOfSample": Date.now(),
                "uncertaintyInMilliseconds": 10,
                "legalValue": "(UNREACHABLE, REACHABLE)"
            }, {
                "name": "name",
                "value": latestState?.name || '',
                "scale": "",
                "timestampOfSample": Date.now(),
                "uncertaintyInMilliseconds": 10
            },
            {
                "name": "turnOnState",
                "value": latestState?.turnOnState || 'OFF',
                "scale": "",
                "timestampOfSample": Date.now(),
                "uncertaintyInMilliseconds": 10
            }]
        } else if (deviceCode === 'SPEM-003CEBEU') {
            //triple phrase electricity meter
            result.payload.attributes = [{
                "name": "connectivity",
                "value": latestState?.connectivity || 'UNREACHABLE',
                "scale": "",
                "timestampOfSample": Date.now(),
                "uncertaintyInMilliseconds": 10,
                "legalValue": "(UNREACHABLE, REACHABLE)"
            }, {
                "name": "name",
                "value": latestState?.name || '',
                "scale": "",
                "timestampOfSample": Date.now(),
                "uncertaintyInMilliseconds": 10
            },
            {
                "name": "electricityCapacity",
                "value": latestState?.electricityCapacity || 0,
                "scale": "W",
                "timestampOfSample": Date.now(),
                "uncertaintyInMilliseconds": 10,
                "legalValue": "[0, 10000]"
            }]
        } else if (deviceCode === 'S3EM-002CXCEU') {
            //two electricity meter with one switch
            result.payload.attributes = [
                {
                    "name": "connectivity",
                    "value": latestState?.connectivity || 'UNREACHABLE',
                    "scale": "",
                    "timestampOfSample": Date.now(),
                    "uncertaintyInMilliseconds": 10,
                    "legalValue": "(UNREACHABLE, REACHABLE)"
                },
                {
                    "name": "name",
                    "value": latestState?.name || '',
                    "scale": "",
                    "timestampOfSample": Date.now(),
                    "uncertaintyInMilliseconds": 10
                },
                {
                    "name": "turnOnState",
                    "value": latestState?.turnOnState || 'OFF',
                    "scale": "",
                    "timestampOfSample": Date.now(),
                    "uncertaintyInMilliseconds": 10
                },
                {
                    "name": "electricityCapacity",
                    "value": latestState?.electricityCapacity || 0,
                    "scale": "W",
                    "timestampOfSample": Date.now(),
                    "uncertaintyInMilliseconds": 10,
                    "legalValue": "[0, 10000]"
                }]
        } else {
            console.error(`Unsupported device code: ${deviceCode}`, applianceId);
        }
        return result
    }

    static async handleTemperatureReading(payload: any) {
        const applianceId = payload.appliance?.applianceId || ''
        const latestState = await db().mojotvDeviceLatestStatusGet(applianceId)
        const result = {
            "header": {
                "namespace": "DuerOS.ConnectedHome.Query",
                "name": "GetTemperatureReadingResponse",
                "messageId": randomUUID(),
                "payloadVersion": "1"
            },
            "payload": {
                "temperatureReading": {
                    "value": latestState?.temperature || 0,
                    "scale": "CELSIUS"
                },
                "applianceResponseTimestamp": new Date().toISOString()
            }
        }
        return result
    }
    static async handleHumidityReading(payload: any) {
        const applianceId = payload.appliance?.applianceId || ''
        const latestState = await db().mojotvDeviceLatestStatusGet(applianceId)
        const result = {
            "header": {
                "namespace": "DuerOS.ConnectedHome.Query",
                "name": "GetTargetHumidityResponse",
                "messageId": randomUUID(),
                "payloadVersion": "1"
            },
            "payload": {
                "attributes": [{
                    "name": "humidity",
                    "value": latestState?.humidity || 0,
                    "scale": "%",
                    "timestampOfSample": Date.now(),
                    "uncertaintyInMilliseconds": 10,
                    "legalValue": "[0, 100]"
                }]
            }
        }
        return result
    }


    static async deviceSync(openUids: string[], botId = config.duerOsBotId) {
        if (!botId) {
            console.error('DuerOS Bot ID is not defined');
            return
        }
        if (!botId || openUids.length === 0) return;
        if (openUids.length > 5) {
            //需要同步的用户openUid信息，每次同步的openUid不超过5个。	
            throw new Error("openUids length should not exceed 5");
        }
        const logId = Date.now().toString(); //开发者调用接口的唯一标识，建议使用时间戳
        const result: { status: number; msg: string, data: { failed: string[]; succeed: string[] } } = await fetch("https://xiaodu.baidu.com/saiya/smarthome/devicesync", {
            method: "POST",
            headers: {
                "Content-Type": "application/json"
            },
            body: JSON.stringify({ botId, openUids, logId })
        }).then(res => res.json());
        if (result.status !== 0) {
            console.error(`DuerOS Device Sync failed: ${result.msg} failed openUids: ${result.data.failed}`);
            return;
        }
    }
    static async changeReport(openUid: string, applianceId: string, attributeName: string, botId = config.duerOsBotId) {
        if (!botId) {
            console.error('DuerOS Bot ID is not defined');
            return
        }
        const result = await fetch("https://xiaodu.baidu.com/saiya/smarthome/changereport", {
            method: "POST",
            headers: {
                "Content-Type": "application/json"
            },
            body: JSON.stringify({
                header: {
                    namespace: "DuerOS.ConnectedHome.Control",
                    name: "ChangeReportRequest",
                    messageId: randomUUID(),
                    payloadVersion: "1"
                },
                payload: {
                    botId,
                    openUid,
                    appliance: {
                        applianceId,
                        attributeName
                    }
                }
            })
        }).then(res => res.json()).catch(console.error);
        if (result?.status !== 0) {
            //ignore this kind of error to reduce logs
            console.error("change report: ", result.status, result.msg, result.messageId, attributeName, botId)
        }
    }
}