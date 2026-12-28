import { getSocialRedirectUrl } from '../api/accountApi.js'

export default function SocialLoginButtons() {
  const handleSocialLogin = (provider) => {
    window.location.assign(getSocialRedirectUrl(provider))
  }

  return (
    <>
      <div className="account-divider">hoặc tiếp tục với</div>
      <div className="social-buttons">
        <button
          type="button"
          className="btn social-btn"
          onClick={() => handleSocialLogin('google')}
        >
          <span>Google</span>
        </button>
        <button
          type="button"
          className="btn social-btn"
          onClick={() => handleSocialLogin('facebook')}
        >
          <span>Facebook</span>
        </button>
      </div>
    </>
  )
}
