import { useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import pb from '../lib/pb'

const KIT_OPTIONS = [
    { amount: 160, label: '2 kits $160' },
    { amount: 320, label: '4 kits $320' },
    { amount: 480, label: '6 kits $480' },
]

function returnMessage(status) {
    if (status === 'approved') return 'Recibimos tu donación. Gracias por apoyar este proyecto.'
    if (status === 'pending' || status === 'in_process') return 'Tu pago quedó pendiente. Cuando Mercado Pago lo confirme, quedará registrado.'
    if (status) return 'El pago no se completó. Puedes intentarlo de nuevo.'
    return ''
}

function ProjectDonate({ projectId, title }) {
    const [params] = useSearchParams()
    const returned = returnMessage(params.get('status') || params.get('collection_status') || '')
    const [name, setName] = useState('')
    const [email, setEmail] = useState('')
    const [amount, setAmount] = useState(null)
    const [error, setError] = useState('')
    const [submitting, setSubmitting] = useState(false)

    const onSubmit = async (event) => {
        event.preventDefault()
        if (submitting) return

        const pesos = Number(amount)
        if (!KIT_OPTIONS.some((option) => option.amount === pesos)) {
            setError('Elige 2, 4 o 6 kits')
            return
        }
        if (name.trim().length < 2) {
            setError('Ingresa tu nombre')
            return
        }
        if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())) {
            setError('Ingresa un correo válido')
            return
        }

        setError('')
        setSubmitting(true)
        try {
            const data = await pb.send('/api/donaciones/checkout', {
                method: 'POST',
                body: {
                    projectId,
                    name: name.trim(),
                    email: email.trim(),
                    amount: pesos,
                },
            })
            if (!data?.url) {
                setError('No se pudo iniciar el pago')
                setSubmitting(false)
                return
            }
            window.location.assign(data.url)
        } catch (err) {
            setError(err?.response?.message || 'No se pudo iniciar el pago. Intenta de nuevo.')
            setSubmitting(false)
        }
    }

    return (
        <section className='project-donate'>
            <h2>Donar</h2>
            <p className='donate-help'>
                {title
                    ? `Tu aportación se destina a ${title}. El pago se procesa en Mercado Pago.`
                    : 'El pago se procesa en Mercado Pago.'}
            </p>
            {returned && <p className={`donate-feedback${returned.startsWith('Recibimos') || returned.startsWith('Tu pago quedó') ? ' is-ok' : ''}`}>{returned}</p>}
            {error && <p className='donate-feedback is-error'>{error}</p>}
            <form className='donate-layout' onSubmit={onSubmit}>
                <div className='donate-options' role='radiogroup' aria-label='Opciones de donación'>
                    {KIT_OPTIONS.map((option) => (
                        <button
                            key={option.amount}
                            type='button'
                            role='radio'
                            aria-checked={amount === option.amount}
                            className={amount === option.amount ? 'donate-option is-selected' : 'donate-option'}
                            onClick={() => setAmount(option.amount)}>
                            {option.label}
                        </button>
                    ))}
                </div>
                <div className='donate-fields'>
                    <label>
                        <span>Nombre</span>
                        <input
                            name='name'
                            autoComplete='name'
                            value={name}
                            maxLength={80}
                            required
                            onChange={(event) => setName(event.target.value)}
                        />
                    </label>
                    <label>
                        <span>Correo</span>
                        <input
                            name='email'
                            type='email'
                            autoComplete='email'
                            value={email}
                            maxLength={120}
                            required
                            onChange={(event) => setEmail(event.target.value)}
                        />
                    </label>
                </div>
                <button className='btn donate-submit' type='submit' disabled={submitting}>
                    {submitting ? 'Espera…' : 'Donar'}
                </button>
            </form>
        </section>
    )
}

export default ProjectDonate
