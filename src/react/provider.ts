import { createContext, createElement, useContext, useEffect, useMemo, useRef, type ReactNode } from "react"
import { useNavigate, type NavigateOptions } from "react-router"
import { RouterProvider } from "react-router/dom"
import type { ITranslationMessage, ITranslationMessages } from "../core/lang/translate"
import type { IFormatInput } from "../core/lang/formatText"
import { useBoxStore, useEvent } from "./box"
import { feedbackView, type FeedbackView } from "./feedback"
import { authSignalOf, authView, storesOf, type AuthView, type OnAuthenticatedOptions, type Regira } from "./regira"
import type { NamedRoute } from "./route"

const RegiraContext = createContext<Regira | undefined>(undefined)

export type RegiraProviderProps = {
    regira: Regira
    /** what to render; the regira's router when left out */
    children?: ReactNode
}

/** hands `regira` to every hook below it, and renders its router unless it is given children */
export function RegiraProvider({ regira, children }: RegiraProviderProps) {
    const content = children ?? (regira.router ? createElement(RouterProvider, { router: regira.router }) : null)
    return createElement(RegiraContext.Provider, { value: regira }, content)
}

/** the app's {@link Regira}, from the nearest `RegiraProvider` */
export function useRegira(): Regira {
    const regira = useContext(RegiraContext)
    if (!regira) throw new Error("No RegiraProvider above this component: render the app inside <RegiraProvider regira={createRegira(…)}>")
    return regira
}

/** the active language and its messages, on this render */
export interface LangView {
    langCode: string
    fallbackLangCode: string
    setFallbackLangCode(value: string): void
    messages: ITranslationMessages
    /** the messages are in */
    loaded: boolean

    /** the key's message in the active language, else in the fallback language */
    translate(key: string, formatArgs?: IFormatInput): string
    translateMessage(message: ITranslationMessage, formatArgs?: IFormatInput): string
    /** an empty code leaves the language as it is */
    setLangCode(value: string): void
    replaceMessages(value: ITranslationMessages): ITranslationMessages
    loadMessages(values: ITranslationMessages): ITranslationMessages
}

/** the app's language: a switch re-renders every component that uses it */
export function useLang(): LangView {
    const regira = useRegira()
    const { lang } = regira
    const version = useBoxStore(storesOf(regira).lang)
    return useMemo(
        () => ({
            langCode: lang.langCode.value,
            fallbackLangCode: lang.fallbackLangCode.value,
            setFallbackLangCode: (value: string) => void (lang.fallbackLangCode.value = value),
            messages: lang.messages.value,
            loaded: lang.loaded.value,
            translate: lang.translate,
            translateMessage: lang.translateMessage,
            setLangCode: lang.setLangCode,
            replaceMessages: lang.replaceMessages,
            loadMessages: lang.loadMessages,
        }),
        [lang, version]
    )
}

/**
 * who is signed in: re-renders on a sign-in, a sign-out, a refresh, a navigation (for `isRequired`) and when auth has
 * started (`ready`)
 */
export function useAuth(): AuthView {
    const regira = useRegira()
    const version = useBoxStore(storesOf(regira).auth)
    return useMemo(() => authView(regira.authState, regira.ready.value), [regira, version])
}

/** the app-wide feedback */
export function useAppFeedback(): FeedbackView {
    const regira = useRegira()
    const version = useBoxStore(storesOf(regira).feedback)
    return useMemo(() => feedbackView(regira.feedback), [regira, version])
}

/**
 * Runs `handler` whenever an authenticated token arrives while the component is mounted: signing in, a refresh (a
 * tenant switch included), and a token restored from storage on a reload. Re-validating the same token does not run it.
 * With `immediate` (the default) it also runs on mount when a token is already there, so a view's first fetch can be
 * this call and nothing else. A page that signed-out visitors use too fetches on mount itself and passes
 * `{ immediate: false }` here, to fetch again after sign-in. The handler on the latest render is the one that runs.
 * The immediate run happens once per mount, StrictMode's second run of the effect included. A component hidden by an
 * `<Activity>` runs it when it shows again if a token arrived in the meantime.
 */
export function useOnAuthenticated(handler: () => unknown, { immediate = true }: OnAuthenticatedOptions = {}): void {
    const regira = useRegira()
    const run = useEvent(handler)
    // what the subscription last saw before it stopped: a ref survives StrictMode's second run of the effect and a
    // hidden <Activity>, which stop the effect and start it again
    const paused = useRef<{ regira: Regira; signal: unknown }>(undefined)
    useEffect(() => {
        const signal = authSignalOf(regira)
        const before = paused.current
        // the first run follows `immediate`; a later one runs for a token that came while the effect was stopped
        const runNow = before?.regira === regira ? before.signal !== signal() : immediate
        const stop = regira.onAuthenticated(run, { immediate: runNow })
        return () => {
            stop()
            paused.current = { regira, signal: signal() }
        }
    }, [regira, run, immediate])
}

export type NavigateByName = (route: NamedRoute, options?: NavigateOptions) => void

/** navigates to a named route of the regira's router: `navigateByName({ name: "ThingForm", params: { id } })` */
export function useNavigateByName(): NavigateByName {
    const regira = useRegira()
    const navigate = useNavigate()
    return useEvent((route: NamedRoute, options?: NavigateOptions) => void navigate(regira.pathByName(route), options))
}
