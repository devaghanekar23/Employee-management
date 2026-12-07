pipeline {
    agent any

    environment {
        DOCKER_IMAGE   = 'devaghanekar/employee-management'
        IMAGE_TAG      = "${BUILD_NUMBER}"
        DOCKER_CRED_ID = 'docker-hub-credentials'

        DEV_NAMESPACE  = 'employee-app-dev'
        TEST_NAMESPACE = 'employee-app-test'
        PROD_NAMESPACE = 'employee-app-prod'

        SERVICE_NAME   = 'employee-app-service'
    }

    stages {

        stage('Checkout Master Branch') {
            steps {
                git branch: 'master',
                    url: 'https://github.com/devaghanekar23/Employee-management.git'
            }
        }

        stage('Build Docker Image') {
            steps {
                sh '''
                    docker build -t ${DOCKER_IMAGE}:${IMAGE_TAG} .
                '''
            }
        }

        stage('Push to Docker Hub') {
            steps {
                withCredentials([
                    usernamePassword(
                        credentialsId: "${DOCKER_CRED_ID}",
                        usernameVariable: 'DOCKER_USER',
                        passwordVariable: 'DOCKER_PASS'
                    )
                ]) {
                    sh '''
                        set +x
                        echo "$DOCKER_PASS" | docker login \
                          -u "$DOCKER_USER" --password-stdin

                        docker push ${DOCKER_IMAGE}:${IMAGE_TAG}
                    '''
                }
            }
        }

        // ======================================
        // DEVELOPMENT
        // ======================================

        stage('Deploy Development') {
            steps {
                script {
                    deployEnvironment(env.DEV_NAMESPACE, 'DEV')
                }
            }
        }

        // ======================================
        // TESTING
        // ======================================

        stage('Deploy Testing') {
            steps {
                script {
                    deployEnvironment(env.TEST_NAMESPACE, 'TEST')
                }
            }
        }

        // ======================================
        // MANUAL APPROVAL
        // ======================================

        stage('Production Approval') {
            steps {
                timeout(time: 30, unit: 'MINUTES') {
                    input(
                        message: 'Development and Testing successful. Deploy to Production?',
                        ok: 'Approve Production'
                    )
                }
            }
        }

        // ======================================
        // PRODUCTION
        // ======================================

        stage('Deploy Production') {
            steps {
                script {
                    deployEnvironment(env.PROD_NAMESPACE, 'PROD')
                }
            }
        }

        // ======================================
        // FINAL VERIFICATION
        // ======================================

        stage('Final Verification') {
            steps {
                sh '''
                    echo "========== DEVELOPMENT =========="
                    kubectl get all -n ${DEV_NAMESPACE}

                    echo "========== TESTING =========="
                    kubectl get all -n ${TEST_NAMESPACE}

                    echo "========== PRODUCTION =========="
                    kubectl get all -n ${PROD_NAMESPACE}
                '''
            }
        }
    }

    post {
        success {
            echo "All environments deployed successfully!"
            echo "Docker Image: ${env.DOCKER_IMAGE}:${env.IMAGE_TAG}"
        }

        failure {
            echo "Pipeline failed. Check Jenkins console output."
        }

        always {
            sh '''
                docker image rm ${DOCKER_IMAGE}:${IMAGE_TAG} || true
                docker logout || true
            '''
        }
    }
}


// ==========================================
// REUSABLE ENVIRONMENT DEPLOYMENT FUNCTION
// ==========================================

def deployEnvironment(String namespace, String envName) {

    echo "Starting ${envName} deployment"

    // 1. Create namespace automatically

    sh """
        kubectl create namespace ${namespace} \
          --dry-run=client -o yaml | kubectl apply -f -
    """

    // 2. Apply environment-specific resources

    sh """
        sed 's|namespace: employee-app|namespace: ${namespace}|g' \
          k8s/configmap.yml | kubectl apply -f -

        sed 's|namespace: employee-app|namespace: ${namespace}|g' \
          k8s/secret.yml | kubectl apply -f -

        sed 's|namespace: employee-app|namespace: ${namespace}|g' \
          k8s/pvc.yml | kubectl apply -f -

        sed 's|namespace: employee-app|namespace: ${namespace}|g' \
          k8s/mysql.yml | kubectl apply -f -

        kubectl rollout status deployment/mysql \
          -n ${namespace} --timeout=240s
    """

    // 3. Create Service only if it does not exist
    // Use ClusterIP to avoid NodePort conflicts
    // between three environments.

    sh """
        kubectl get svc ${env.SERVICE_NAME} \
          -n ${namespace} >/dev/null 2>&1 || \
        sed -e 's|namespace: employee-app|namespace: ${namespace}|g' \
            -e 's|type: NodePort|type: ClusterIP|g' \
            -e '/nodePort:/d' \
            k8s/service.yml | kubectl apply -f -
    """

    // 4. Detect current live color

    def active = sh(
        script: """
            kubectl get endpoints ${env.SERVICE_NAME} \
              -n ${namespace} \
              -o jsonpath='{.subsets[0].addresses[0].ip}' \
              2>/dev/null || true
        """,
        returnStdout: true
    ).trim()

    def activeColor = ''

    if (active) {
        activeColor = sh(
            script: """
                kubectl get svc ${env.SERVICE_NAME} \
                  -n ${namespace} \
                  -o jsonpath='{.spec.selector.version}'
            """,
            returnStdout: true
        ).trim()
    }

    def newColor = (activeColor == 'blue') ? 'green' : 'blue'

    echo "${envName}: Active=${activeColor ?: 'none'}"
    echo "${envName}: Deploying=${newColor}"

    // 5. Deploy new Blue-Green version

    sh """
        sed -e 's|namespace: employee-app|namespace: ${namespace}|g' \
            -e 's|__COLOR__|${newColor}|g' \
            -e 's|__IMAGE__|${env.DOCKER_IMAGE}:${env.IMAGE_TAG}|g' \
            k8s/templates/deployment.tpl.yml | kubectl apply -f -

        kubectl rollout status deployment/employee-app-${newColor} \
          -n ${namespace} --timeout=240s
    """

    // 6. Smoke test BEFORE traffic switch

    sh """
        POD_IP=\$(kubectl get pods \
          -n ${namespace} \
          -l app=employee-app,version=${newColor} \
          -o jsonpath='{.items[0].status.podIP}')

        test -n "\$POD_IP"

        echo "Testing ${envName} at \$POD_IP"

        kubectl run smoke-${envName}-\${BUILD_NUMBER} \
          --rm -i --restart=Never \
          --image=busybox:1.36 \
          -n ${namespace} -- \
          wget -q -T 10 -O /dev/null \
          http://\$POD_IP:3000/login
    """

    echo "${envName} smoke test passed!"

    // 7. Switch traffic only after successful test

    sh """
        kubectl patch svc ${env.SERVICE_NAME} \
          -n ${namespace} \
          -p '{"spec":{"selector":{"app":"employee-app","version":"${newColor}"}}}'

        kubectl get endpoints ${env.SERVICE_NAME} -n ${namespace}
    """

    echo "${envName} deployment completed successfully!"
    echo "Live color: ${newColor}"
    echo "Previous color: ${activeColor ?: 'none'}"
}
