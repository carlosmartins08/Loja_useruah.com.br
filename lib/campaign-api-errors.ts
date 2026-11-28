import { HttpRequestError } from '@/lib/http-client';

const registrationFieldLabels: Record<string, string> = {
  organizationName: 'nome da organização',
  responsibleName: 'pessoa responsável',
};

export function getCampaignEligibilityErrorMessage(error: unknown) {
  if (!(error instanceof HttpRequestError)) return null;

  if (error.body?.detail === 'campaign_requires_published_product') {
    return 'Vincule ao menos um CatalogItem publicado antes de enviar ou ativar a campanha.';
  }
  if (error.body?.detail === 'impact_review_required') {
    return 'Esta campanha nao tem revisao de impacto aprovada. Solicite a regularizacao da revisao antes de ativar ou reativar.';
  }

  switch (error.body?.error) {
    case 'term_not_published':
      return 'O termo especifico de gestor comunitario ainda nao foi publicado para leitura. As acoes de campanha estao suspensas ate a publicacao e o aceite.';
    case 'terms_not_accepted':
      return 'Aceite o termo vigente da organização antes de prosseguir.';
    case 'registration_required':
      return 'Complete seu cadastro de gestor comunitário antes de prosseguir.';
    case 'registration_action_requirements_incomplete': {
      const missing = (error.body.missingFields ?? [])
        .map((field) => registrationFieldLabels[field])
        .filter((field): field is string => Boolean(field));
      return missing.length > 0
        ? `Complete seu cadastro antes de prosseguir: ${missing.join(' e ')}.`
        : 'Complete os dados obrigatórios do cadastro de gestor comunitário antes de prosseguir.';
    }
    case 'registration_validation_unavailable':
      return 'Não foi possível validar seu cadastro agora. Tente novamente mais tarde.';
    default:
      return null;
  }
}
