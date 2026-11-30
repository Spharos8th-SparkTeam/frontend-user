import { SignUpForm, type SignUpFormProps } from "@/components/organisms/SignUpForm";
import {
    SocialTermsDialog,
    type SocialTermsDialogProps,
} from "@/components/organisms/SocialTermsDialog";

type SignUpTemplateProps = {
    form: SignUpFormProps;
    socialTerms: SocialTermsDialogProps;
};

export function SignUpTemplate({ form, socialTerms }: SignUpTemplateProps) {
    return (
        <>
            <SignUpForm {...form} />
            <SocialTermsDialog {...socialTerms} />
        </>
    );
}
