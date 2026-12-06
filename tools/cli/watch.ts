#!/usr/bin/env node
import { cli } from '#cli/index'

process.argv.push('--watch')
void cli()
