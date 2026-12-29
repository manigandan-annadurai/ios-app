import { zodResolver } from '@hookform/resolvers/zod'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { useState } from 'react'
import { useForm } from 'react-hook-form'
import { createSubmitKey } from './api.js'

// Every change can move balances, budgets and availability, so all data refreshes together.
export function useSave({ save, onDone }) {
  const client = useQueryClient()
  return useMutation({
    mutationFn: save,
    onSuccess: async (result, input) => {
      onDone?.(result, input)
      await client.invalidateQueries({ predicate: q => q.queryKey[0] !== 'session' })
    }
  })
}
// Field names match the API, so its messages land on the right inputs.
export function useApiForm({ schema, defaultValues, save, onDone }) {
  const form = useForm({ resolver: zodResolver(schema), defaultValues })
  const [submitKey] = useState(createSubmitKey)
  const mutation = useSave({ save: input => save(input, submitKey(input)), onDone })
  const submit = form.handleSubmit(async input => {
    if (mutation.isPending) return
    form.clearErrors('root')
    try { await mutation.mutateAsync(input) } catch (err) {
      const known = Object.entries(err.fields ?? {}).filter(([name]) => name.split('.')[0] in form.getValues())
      known.forEach(([name, message], i) => form.setError(name, { message }, { shouldFocus: i === 0 }))
      if (!known.length) form.setError('root', { message: err.message })
    }
  })
  return { ...form, submit, pending: mutation.isPending, errors: form.formState.errors, dirty: form.formState.isDirty }
}
