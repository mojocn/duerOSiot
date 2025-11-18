import { Hono } from 'hono'
import { IotDuerOS } from '../services/iot-dueros'
import { db } from 'src/services/redis'


const iotProvider = new Hono()

interface DuerOSHeader {
    name: string
    namespace: string
    messageId: string
    payloadVersion: string
}

iotProvider.post('/dueros', async (c) => {
    const { header, payload }: { header: DuerOSHeader, payload: any } = await c.req.json()
    const accessToken = payload.accessToken || ''
    const duerosOpenUid = payload.openUid || ''
    const uKey = await db().oAuthAccessTokenUkey(accessToken)// or use the token to fetch user info from auth server API
    if (!uKey) {
        throw new Error('Invalid access token')
    }
    const userId = uKey.id
    //todo:: use uKey.inst to dispatch to different server instance of IoTBroker
    const instanceId = uKey.inst

    //save userId dueros open ID relation
    await db().duerOsOpenUidSet(userId, duerosOpenUid)



    let result: any
    console.debug("action: ", header.name)
    console.debug("payload", JSON.stringify(payload))
    if (header.name == "DiscoverAppliancesRequest" && header.namespace === "DuerOS.ConnectedHome.Discovery") {
        result = await IotDuerOS.handleDiscoverAppliances(payload)
        console.log(JSON.stringify(result))
    } else if (header.name === "TurnOnRequest" && header.namespace === "DuerOS.ConnectedHome.Control") {
        result = await IotDuerOS.handleSwitchToggle(payload, 'ON')
    } else if (header.name === "TurnOffRequest" && header.namespace === "DuerOS.ConnectedHome.Control") {
        result = await IotDuerOS.handleSwitchToggle(payload, 'OFF')
    } else if (header.name === "SetBrightnessPercentageRequest" && header.namespace === "DuerOS.ConnectedHome.Control") {
        result = await IotDuerOS.handleBrightnessPercentage(payload)
    } else if (header.name === "GetHumidityRequest" && header.namespace === "DuerOS.ConnectedHome.Query") {
        result = await IotDuerOS.handleHumidityReading(payload)
    } else if (header.name === "GetTemperatureReadingRequest" && header.namespace === "DuerOS.ConnectedHome.Query") {
        result = await IotDuerOS.handleTemperatureReading(payload)
    } else if (header.name === "GetElectricityCapacityRequest" && header.namespace === "DuerOS.ConnectedHome.Query") {
        //electricity meter is not supported by duerOS
        result = await IotDuerOS.handleElectricityCapacityRequest(payload)
    } else if (header.name === "ReportStateRequest" && header.namespace === "DuerOS.ConnectedHome.Query") {
        result = await IotDuerOS.handleReportStateRequest(payload)
    } else if (header.name === "SetColorRequest" && header.namespace === "DuerOS.ConnectedHome.Control") {
        result = await IotDuerOS.handleSetColorRequest(payload)
    } else {
        console.error('Unknown DuerOS request:', header.name, 'in namespace:', header.namespace, JSON.stringify(payload))
    }
    console.debug("dueros result: ", JSON.stringify(result))
    return c.json(result)
})


export default iotProvider


