import axios, { type AxiosInstance, type AxiosResponse } from "axios"
import { toFormData } from "../../utilities/file-utility"

export interface AxiosWithFilesInstance extends AxiosInstance {
    /** Downloads `url` as a Blob named `filename`, or from Content-Disposition without one; saves nothing — pass it to `saveAs` from `@regira/modules/utilities/file-utility`. */
    getFile(url: string, method?: string, filename?: string, type?: string): Promise<Blob>
    upload(url: string, files: Array<Blob>, options?: UploadOptions): Promise<AxiosResponse>
}

let _myAxios: AxiosWithFilesInstance

export function initAxios(config: { api: string; includeCredentials?: boolean }): AxiosWithFilesInstance {
    const { api: baseURL, includeCredentials: withCredentials } = config
    const myAxios = axios.create({
        baseURL,
        withCredentials,
    })
    Object.defineProperties(myAxios, {
        getFile: {
            value: getFile,
            configurable: true,
        },
        upload: {
            value: upload,
            configurable: true,
        },
    })

    // when responseType is 'blob', transform response error to JSON (otherwise response error is also a blob...)
    // https://github.com/axios/axios/issues/815
    myAxios.interceptors.response.use(
        (response) => response,
        (error) => {
            if (
                error.request?.responseType === "blob" &&
                error.response?.data instanceof Blob &&
                error.response.data.type &&
                error.response.data.type.toLowerCase().indexOf("json") != -1
            ) {
                return new Promise((_, reject) => {
                    let reader = new FileReader()
                    reader.onload = () => {
                        // a body that is not JSON after all (empty, truncated) keeps the blob — the request must still reject,
                        // or the download never settles
                        try {
                            error.response.data = JSON.parse(reader.result as string)
                        } catch {
                            // keep the blob
                        }
                        reject(error)
                    }

                    reader.onerror = () => {
                        reject(error)
                    }

                    reader.readAsText(error.response.data)
                })
            }

            return Promise.reject(error)
        }
    )

    _myAxios = myAxios as AxiosWithFilesInstance
    return _myAxios
}

export function useAxios(): AxiosWithFilesInstance {
    if (_myAxios == null) {
        throw Error("Api-Axios is not initialized yet. Call 'initApiAxios(config)' first.")
    }
    return _myAxios
}

/** Downloads `url` as a Blob named `filename`, or from Content-Disposition without one; saves nothing — pass it to `saveAs` from `@regira/modules/utilities/file-utility`. */
export async function getFile(url: string, method: string = "GET", filename?: string, type?: string): Promise<Blob> {
    const response = await _myAxios({ url, method, responseType: "blob" })

    // an app's own interceptor may answer a refused request with the error instead of rejecting
    if (axios.isAxiosError(response)) {
        throw response
    }

    if (type == null) {
        type = response.headers["content-type"] as string | undefined
    }

    const blob = new Blob([response.data], { type })

    if (!filename) {
        // try to get filename from content-disposition header
        const disposition = response.headers["content-disposition"]
        if (disposition) {
            var filenameRegex = /filename[^;=\n]*=((['"]).*?\2|[^;\n]*)/
            var matches = filenameRegex.exec(disposition)
            if (matches != null && matches[1]) {
                filename = matches[1].replace(/['"]/g, "")
            }
        }
    }
    if (filename) {
        Object.defineProperty(blob, "name", { value: filename, configurable: true, writable: true, enumerable: true })
    }

    return blob
}

type UploadOptions = Record<string, unknown> & {
    method?: string
    headers?: Record<string, string>
    data?: Record<string, unknown>
    /** the form field the files are sent in; default "file" (toFormData's own default is "files") */
    filesParameterName?: string
}
// upload blob
export async function upload(url: string, files: Array<Blob>, options?: UploadOptions): Promise<AxiosResponse> {
    const { method = "POST", headers, data = {}, filesParameterName = "file" } = options || {}
    const formData = toFormData(files, data, { filesParameterName })

    const response = await _myAxios({
        method: method,
        url,
        data: formData,
        headers: {
            "Content-Type": "multipart/form-data",
            ...(headers || {}),
        },
    })

    // an app's own interceptor may answer a refused request with the error instead of rejecting
    if (axios.isAxiosError(response)) {
        throw response
    }

    return response
}
