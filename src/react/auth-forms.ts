import { useEffect, useMemo, useRef } from "react"
import {
    createChangePasswordForm,
    createForgotPasswordForm,
    createLoginForm,
    createResetPasswordForm,
    type ForgotPasswordOptions,
} from "../core/auth/forms"
import type { IAuthService } from "../core/auth/auth-service"
import { useController, useLatest } from "./box"
import { toEmit } from "./events"
import { useRegira } from "./provider"

function useAuthService(): IAuthService {
    const { auth } = useRegira()
    if (!auth) throw new Error("This form needs auth: createRegira({ auth: { … } })")
    return auth.service
}

export type LoginFormIn = {
    /** the username the form starts with */
    username?: string
    onSigningIn?(username?: string): void
    onSuccess?(username?: string): void
    onFail?(username?: string): void
    onForgotPassword?(username?: string): void
}
export type LoginFormOut = {
    username: string
    setUsername(value: string): void
    password: string
    setPassword(value: string): void
    failed: boolean
    signingIn: boolean
    isLockedOut: boolean
    /** the password was right but the account (or its e-mail/phone) is not confirmed yet */
    isNotAllowed: boolean
    /** the HTTP status of the last failed sign-in (401, 429, …); `undefined` before a failure and after one without a response */
    failedStatus: number | undefined
    handleSubmit(): Promise<void>
    handleForgotPassword(): void
}

/** a sign-in form over the app's auth state */
export function useLoginForm(input: LoginFormIn = {}): LoginFormOut {
    const { authState } = useRegira()
    const latest = useLatest(input)
    const [form, version] = useController((box) => createLoginForm({ box, username: input.username, login: authState.login, emit: toEmit(latest) }))
    return useMemo(
        () => ({
            username: form.username.value,
            setUsername: (value: string) => void (form.username.value = value),
            password: form.password.value,
            setPassword: (value: string) => void (form.password.value = value),
            failed: form.failed.value,
            signingIn: form.signingIn.value,
            isLockedOut: form.isLockedOut.value,
            isNotAllowed: form.isNotAllowed.value,
            failedStatus: form.failedStatus.value,
            handleSubmit: form.handleSubmit,
            handleForgotPassword: form.handleForgotPassword,
        }),
        [form, version]
    )
}

export type ChangePasswordFormIn = {
    onSuccess?(): void
    onFail?(ex?: any): void
}
export type ChangePasswordFormOut = {
    currentPassword: string
    setCurrentPassword(value: string): void
    newPassword: string
    setNewPassword(value: string): void
    confirmPassword: string
    setConfirmPassword(value: string): void
    isLoading: boolean
    isSuccess: boolean | undefined
    passwordsMatch: boolean
    isFormValid: boolean
    handleSubmit(): Promise<void>
}

export function useChangePasswordForm(input: ChangePasswordFormIn = {}): ChangePasswordFormOut {
    const service = useAuthService()
    const latest = useLatest(input)
    const [form, version] = useController((box) => createChangePasswordForm({ box, service, emit: toEmit(latest) }))
    return useMemo(
        () => ({
            currentPassword: form.currentPassword.value,
            setCurrentPassword: (value: string) => void (form.currentPassword.value = value),
            newPassword: form.newPassword.value,
            setNewPassword: (value: string) => void (form.newPassword.value = value),
            confirmPassword: form.confirmPassword.value,
            setConfirmPassword: (value: string) => void (form.confirmPassword.value = value),
            isLoading: form.isLoading.value,
            isSuccess: form.isSuccess.value,
            passwordsMatch: form.passwordsMatch(),
            isFormValid: form.isFormValid(),
            handleSubmit: form.handleSubmit,
        }),
        [form, version]
    )
}

export type ForgotPasswordFormIn = {
    /** the username the form shows; a new one replaces what was typed */
    username?: string
    options: ForgotPasswordOptions
    onSuccess?(username?: string): void
    onFail?(ex?: any): void
    onLogin?(username?: string): void
}
export type ForgotPasswordFormOut = {
    username: string
    setUsername(value: string): void
    isLoading: boolean
    isFormValid: boolean
    isSuccess: boolean | undefined
    handleSubmit(): Promise<void>
}

export function useForgotPasswordForm(input: ForgotPasswordFormIn): ForgotPasswordFormOut {
    const service = useAuthService()
    const latest = useLatest(input)
    const [form, version] = useController((box) =>
        createForgotPasswordForm({ box, service, username: input.username, options: input.options, emit: toEmit(latest) })
    )
    const username = useRef(input.username)
    useEffect(() => {
        if (username.current === input.username) return
        username.current = input.username
        form.onUsernameChange(input.username)
    }, [form, input.username])
    return useMemo(
        () => ({
            username: form.username.value,
            setUsername: (value: string) => void (form.username.value = value),
            isLoading: form.isLoading.value,
            isFormValid: form.isFormValid(),
            isSuccess: form.isSuccess.value,
            handleSubmit: form.handleSubmit,
        }),
        [form, version]
    )
}

export type ResetPasswordFormIn = {
    /** the reset token from the recovery link (e-mail) */
    token: string
    onSuccess?(): void
    onFail?(ex?: any): void
    onLogin?(): void
}
export type ResetPasswordFormOut = {
    password: string
    setPassword(value: string): void
    confirmPassword: string
    setConfirmPassword(value: string): void
    isLoading: boolean
    isSuccess: boolean | undefined
    passwordsMatch: boolean
    isFormValid: boolean
    handleSubmit(): Promise<void>
}

export function useResetPasswordForm(input: ResetPasswordFormIn): ResetPasswordFormOut {
    const service = useAuthService()
    const latest = useLatest(input)
    const [form, version] = useController((box) => createResetPasswordForm({ box, service, token: () => latest.current.token, emit: toEmit(latest) }))
    return useMemo(
        () => ({
            password: form.password.value,
            setPassword: (value: string) => void (form.password.value = value),
            confirmPassword: form.confirmPassword.value,
            setConfirmPassword: (value: string) => void (form.confirmPassword.value = value),
            isLoading: form.isLoading.value,
            isSuccess: form.isSuccess.value,
            passwordsMatch: form.passwordsMatch(),
            isFormValid: form.isFormValid(),
            handleSubmit: form.handleSubmit,
        }),
        [form, version]
    )
}
