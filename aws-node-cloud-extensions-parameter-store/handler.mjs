import { GetParameterCommand, SSMClient } from '@aws-sdk/client-ssm'

// The SSM client of the AWS SDK, pointed at the Parameter Store extension.
// The Cloud Extensions runtime answers on this address inside the execution
// environment and calls Parameter Store only when its cache has no fresh value.
const ssm = new SSMClient({ endpoint: 'http://localhost:5333/parameterstore' })

export const reader = async () => {
  const { Parameter } = await ssm.send(
    new GetParameterCommand({ Name: process.env.PARAMETER_NAME }),
  )
  return { name: Parameter.Name, value: Parameter.Value }
}
