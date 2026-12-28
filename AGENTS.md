# Repository instructions

## Pull requests and deployments

- Use a feature branch and create a GitHub pull request targeting `main` for every change, including fixes and documentation. Do not push directly to `main`.
- Treat a request to deploy as a request to use the PR and CI/CD workflow. Run relevant local tests, open the PR, resolve failing checks and review feedback, and wait for required checks and approvals before merging.
- Release through the Storefront CI/CD workflow in GitHub Actions after merge. Do not upload directly to Railway or bypass the workflow. For a redeploy of unchanged `main`, use the workflow dispatch described in [operations](docs/operations.md#github-actions).
- Verify the production workflow and live release before reporting deployment complete. Distinguish a passing PR from a successful production deployment.
