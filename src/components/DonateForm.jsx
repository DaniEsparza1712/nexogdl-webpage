import { useEffect, useMemo, useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import pb from '../lib/pb'

const GENERAL = ''
const CUSTOM = 'custom'
const CLABE = '722969016238499508'
const money = new Intl.NumberFormat('es-MX', {
    style: 'currency',
    currency: 'MXN',
    maximumFractionDigits: 0,
})

function returnMessage(status) {
    if (status === 'approved') return 'Recibimos tu donación. Gracias por apoyar a NEXO.'
    if (status === 'pending' || status === 'in_process') return 'Tu pago quedó pendiente. Cuando Mercado Pago lo confirme, quedará registrado.'
    if (status) return 'El pago no se completó. Puedes intentarlo de nuevo.'
    return ''
}

function wholePesos(value) {
    return Number.isInteger(value) && value >= 1 && value <= 3000
}

export function mapDonationOptions(expanded) {
    const linked = Array.isArray(expanded) ? expanded : expanded ? [expanded] : []
    return linked
        .map((option) => ({
            id: option.id,
            concept: String(option.concept || '').trim(),
            amount: Number(option.quantity),
        }))
        .filter((option) => option.concept && wholePesos(option.amount))
        .sort((a, b) => a.amount - b.amount)
}

function DonateForm({ lockedProject = null, embedded = false }) {
    const [params] = useSearchParams()
    const returned = returnMessage(params.get('status') || params.get('collection_status') || '')
    const requestedSlug = params.get('proyecto') || ''
    const locked = lockedProject != null
    const [projects, setProjects] = useState([])
    const [projectId, setProjectId] = useState(locked ? lockedProject.id : GENERAL)
    const [choice, setChoice] = useState(lockedProject?.options[0]?.id || CUSTOM)
    const [customAmount, setCustomAmount] = useState('')
    const [name, setName] = useState('')
    const [email, setEmail] = useState('')
    const [error, setError] = useState('')
    const [submitting, setSubmitting] = useState(false)
    const [copied, setCopied] = useState(false)

    useEffect(() => {
        if (locked) return undefined
        let active = true
        pb.collection('NEXO_Proyectos')
            .getFullList({
                filter: 'published = true && donations = true',
                sort: 'title',
                expand: 'donation_options',
            })
            .then((records) => {
                if (!active) return
                const next = records.map((record) => ({
                    id: record.id,
                    title: record.title,
                    slug: record.slug,
                    options: mapDonationOptions(record.expand?.donation_options),
                }))
                setProjects(next)
                const match = next.find((project) => project.slug === requestedSlug)
                if (match) {
                    setProjectId(match.id)
                    setChoice(match.options[0]?.id || CUSTOM)
                }
            })
            .catch((err) => {
                console.error('[donaciones] No se pudieron cargar los proyectos', err)
            })
        return () => {
            active = false
        }
    }, [locked, requestedSlug])

    const selected = useMemo(() => {
        if (locked) return lockedProject
        return projects.find((project) => project.id === projectId) || null
    }, [locked, lockedProject, projects, projectId])
    const options = selected?.options || []
    const hasOptions = options.length > 0
    const Title = embedded ? 'h2' : 'h1'

    const onProjectChange = (event) => {
        const nextId = event.target.value
        const nextProject = projects.find((project) => project.id === nextId)
        setProjectId(nextId)
        setChoice(nextProject?.options[0]?.id || CUSTOM)
        setCustomAmount('')
        setError('')
    }

    const onSubmit = async (event) => {
        event.preventDefault()
        if (submitting) return

        const option = selected?.options.find((item) => item.id === choice)
        const pesos = option ? option.amount : Number(customAmount)
        if (choice !== CUSTOM && !option) {
            setError('Elige una opción de donación')
            return
        }
        if (!wholePesos(pesos)) {
            setError('Ingresa una cantidad entre $1 y $3,000')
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
                    projectId: selected ? selected.id : '',
                    optionId: option ? option.id : '',
                    custom: !option,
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
        <section className={embedded ? 'donate-page is-embedded' : 'donate-page'}>
            <Title>Donar</Title>
            <p className='donate-intro'>
                {selected
                    ? `Tu aportación se destina a ${selected.title}.`
                    : 'Tu aportación apoya el trabajo de NEXO, sin destinarse a un proyecto en particular.'}
            </p>
            {returned && <p className={`donate-feedback${returned.startsWith('Recibimos') || returned.startsWith('Tu pago quedó') ? ' is-ok' : ''}`}>{returned}</p>}
            {error && <p className='donate-feedback is-error'>{error}</p>}
            <form className={locked ? 'donate-panel is-locked' : 'donate-panel'} onSubmit={onSubmit}>
                {!locked && (
                    <label className='donate-project'>
                        <span>Proyecto</span>
                        <select value={projectId} onChange={onProjectChange}>
                            <option value={GENERAL}>Donación general</option>
                            {projects.map((project) => (
                                <option key={project.id} value={project.id}>{project.title}</option>
                            ))}
                        </select>
                    </label>
                )}
                {hasOptions && (
                    <div className='donate-options' role='radiogroup' aria-label='Opciones de donación'>
                        {options.map((option) => (
                            <button
                                key={option.id}
                                type='button'
                                role='radio'
                                aria-checked={choice === option.id}
                                className={choice === option.id ? 'donate-option is-selected' : 'donate-option'}
                                onClick={() => {
                                    setChoice(option.id)
                                    setError('')
                                }}>
                                {option.concept}
                                <small>{money.format(option.amount)}</small>
                            </button>
                        ))}
                        <button
                            type='button'
                            role='radio'
                            aria-checked={choice === CUSTOM}
                            className={choice === CUSTOM ? 'donate-option is-selected' : 'donate-option'}
                            onClick={() => {
                                setChoice(CUSTOM)
                                setError('')
                            }}>
                            Otra cantidad
                        </button>
                    </div>
                )}
                <div className='donate-fields'>
                    {(!hasOptions || choice === CUSTOM) && (
                        <label>
                            <span>Cantidad (MXN)</span>
                            <input
                                name='amount'
                                inputMode='numeric'
                                autoComplete='transaction-amount'
                                min={1}
                                max={3000}
                                step={1}
                                value={customAmount}
                                required
                                onChange={(event) => {
                                    const digits = event.target.value.replace(/\D/g, '').slice(0, 4)
                                    if (digits && Number(digits) > 3000) return
                                    setCustomAmount(digits)
                                }}
                            />
                        </label>
                    )}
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
                    {submitting ? 'Espera…' : (
                        <>
                            Donar
                            <img src='/MP.png' alt='Mercado Pago' />
                        </>
                    )}
                </button>
            </form>
            <details className='donate-transfer'>
                <summary>Datos de transferencia</summary>
                <div className='donate-transfer-body'>
                    <img src='/qr.jpeg' alt='Código QR para transferencia' />
                    <div>
                        <span>CLABE</span>
                        <p className='donate-clabe'>{CLABE}</p>
                        <button
                            type='button'
                            className='donate-copy'
                            onClick={() => {
                                navigator.clipboard.writeText(CLABE).then(() => {
                                    setCopied(true)
                                    window.setTimeout(() => setCopied(false), 2000)
                                }).catch(() => setCopied(false))
                            }}>
                            {copied ? 'CLABE copiada' : 'Copiar CLABE'}
                        </button>
                    </div>
                </div>
            </details>
        </section>
    )
}

export default DonateForm
