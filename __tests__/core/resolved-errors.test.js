import { describe, test, expect } from "vitest"
import { AxiosError } from "axios"
import { initAxios, getFile, upload } from "../../src/core/http/axios"
import { EntityServiceBase } from "../../src/core/entities/abstractions"

// axios rejects a refused request, but an app's own response interceptor may return the error instead of rejecting with
// it, and the call then resolves with one. The library's saves and file helpers still throw it.

class TestService extends EntityServiceBase {
    toEntity(item) {
        return Object.assign({}, item)
    }
}

function refusing() {
    const instance = initAxios({ api: "https://api.example.com" })
    instance.defaults.adapter = async (config) => {
        throw new AxiosError("refused", AxiosError.ERR_BAD_REQUEST, config, {}, { status: 400, data: {}, headers: {}, config })
    }
    instance.interceptors.response.use(undefined, (error) => error)
    return instance
}

describe("an interceptor that returns the error", () => {
    test.each([
        ["insert", (service) => service.insert({ $id: 0, id: 0 })],
        ["update", (service) => service.update({ $id: 1, id: 1 })],
    ])("%s throws it", async (_, save) => {
        const service = new TestService(refusing(), { key: "test", api: "/tests" })
        await expect(save(service)).rejects.toMatchObject({ isAxiosError: true, response: { status: 400 } })
    })

    test.each([
        ["getFile", () => getFile("/files/1")],
        ["upload", () => upload("/files", [new Blob(["x"])])],
    ])("%s throws it", async (_, call) => {
        refusing()
        await expect(call()).rejects.toMatchObject({ isAxiosError: true, response: { status: 400 } })
    })
})
