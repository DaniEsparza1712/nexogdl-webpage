import '../styles/Styles.css'
import { Link, useNavigate } from 'react-router-dom'

function Footer(){
    const navigate = useNavigate();
    const goToSection = (id) => {
        navigate("/")
        setTimeout(() => {
            document.getElementById(id)?.scrollIntoView({behavior: 'smooth'})
        }, 100)
    }

    return(
        <div className='footer'>
            {/*Contact info*/}
            <div>
                <h3 style={{color: 'black'}}><b>NEXO</b> Gdl</h3>
                <p className='footer-follow'>Síguenos:</p>
                <a
                    className='footer-social'
                    href='https://www.instagram.com/nexoo.gdl?lqvp=MTV6cDZrMnpxZTZ1OA=='
                    target='_blank'
                    rel='noopener noreferrer'
                    aria-label='Instagram de NEXO Gdl'
                >
                    <img src='/ig.png' alt='Instagram' />
                </a>
            </div>
            {/*Learn more*/}
            <div>
                <h3 style={{color: 'black'}}><b>Conoce más</b></h3>
                <Link to='/about'><p className='contact-link'>Nosotros</p></Link>
                <span onClick={() => goToSection('games')}><p className='contact-link'>Proyectos</p></span>
            </div>
        </div>
    )
}

export default Footer;