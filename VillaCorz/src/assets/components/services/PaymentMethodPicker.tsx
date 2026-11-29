const gcashLogo = 'https://res.cloudinary.com/ql4hruc3/image/upload/v1795364193/villacorz/ui/src/assets/images/gcash.png'
const mayaLogo = 'https://res.cloudinary.com/ql4hruc3/image/upload/v1795364197/villacorz/ui/src/assets/images/maya.png'
const paypalLogo = 'https://res.cloudinary.com/ql4hruc3/image/upload/v1795364201/villacorz/ui/src/assets/images/paypal.png'
const bdoLogo = 'https://res.cloudinary.com/ql4hruc3/image/upload/v1795364146/villacorz/ui/src/assets/images/bdo.png'
const bpiLogo = 'https://res.cloudinary.com/ql4hruc3/image/upload/v1795364154/villacorz/ui/src/assets/images/bpi.png'
const onlineBankLogo = 'https://res.cloudinary.com/ql4hruc3/image/upload/v1795364198/villacorz/ui/src/assets/images/onlinebank.png'

const paymentOptions = [
    { name: 'GCash', logo: gcashLogo },
    { name: 'Maya', logo: mayaLogo },
    { name: 'PayPal', logo: paypalLogo },
    { name: 'BDO', logo: bdoLogo },
    { name: 'Unionbank Internet Banking', logo: onlineBankLogo },
    { name: 'BPI', logo: bpiLogo },
]

type PaymentMethodPickerProps = {
    value: string
    onChange: (method: string) => void
    paymentDetail: string
}

const PaymentMethodPicker = ({
    value,
    onChange,
    paymentDetail,
}: PaymentMethodPickerProps) => (
    <section aria-labelledby="payment-method-heading">
        <h3
            id="payment-method-heading"
            className="font-jakarta text-sm font-semibold text-slate-900 sm:text-base"
        >
            Payment method
        </h3>
        <p className="mt-1 font-poppins text-[13px] text-slate-500 sm:text-sm">
            Linked number: {paymentDetail}
        </p>
        <div className="mt-3 grid gap-2">
            {paymentOptions.map((option) => (
                <label
                    key={option.name}
                    className={`flex min-h-11 cursor-pointer items-center gap-2.5 rounded-lg border px-2.5 py-2 transition ${
                        value === option.name
                            ? 'border-[#006dfc] bg-[#eff6ff]'
                            : 'border-slate-200 bg-white hover:border-[#006dfc]/40'
                    }`}
                >
                    <input
                        type="radio"
                        name="payment-method"
                        value={option.name}
                        checked={value === option.name}
                        onChange={() => onChange(option.name)}
                        className="size-4 shrink-0 accent-[#006dfc]"
                    />
                    <img src={option.logo} alt="" className="size-7 shrink-0 object-contain" />
                    <span className="truncate font-poppins text-xs text-slate-700 sm:text-sm">
                        {option.name}
                    </span>
                </label>
            ))}
        </div>
    </section>
)

export default PaymentMethodPicker
