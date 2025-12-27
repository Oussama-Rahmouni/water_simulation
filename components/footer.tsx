import styles from "./footer.module.css"

export default function Footer() {
  return (
    <footer className={styles.footer}>
      <h1>Expanding perspectives with serene and boundless possibilities</h1>

      <div className={styles.footerLinks}>
        <p>Sign Up</p>
        <p>Log In</p>
      </div>
    </footer>
  )
}

