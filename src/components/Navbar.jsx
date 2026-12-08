import { useState } from 'react'
import '../styles/Styles.css'
import logo from '../assets/logos/NEXO-2.png'
import { Link } from 'react-router-dom';

function Navbar(){
    const [open, setOpen] = useState(false)

    const closeMenu = () => setOpen(false)

    return(
        <div className='navbar'>
            <Link to='/' className='logo-link' onClick={closeMenu}>
                <img src={logo} alt='NEXO' className='navbar-logo'/>
            </Link>

            <button
                type='button'
                className={`navbar-toggle${open ? ' is-open' : ''}`}
                aria-label={open ? 'Cerrar menú' : 'Abrir menú'}
                aria-expanded={open}
                aria-controls='navbar-menu'
                onClick={() => setOpen((value) => !value)}
            >
                <span className='navbar-toggle-bar'/>
                <span className='navbar-toggle-bar'/>
                <span className='navbar-toggle-bar'/>
            </button>

            <nav id='navbar-menu' className={`navbar-links${open ? ' is-open' : ''}`}>
                <Link to='/proyectos' onClick={closeMenu}><p className='navbar-text'>Proyectos</p></Link>
                <Link to='/calendarios' onClick={closeMenu}><p className='navbar-text'>Calendario</p></Link>
                <Link to='/about' onClick={closeMenu}><p className='navbar-text'>Conoce más</p></Link>
                <Link to='/donaciones' className='navbar-donate' onClick={closeMenu}>Donar</Link>
            </nav>
        </div>
    );
}

export default Navbar;
